/**
 * Emails and in-app notifications for subcontractor account approval.
 *
 *  - A new subcontractor account is created with Approval Status "Pending":
 *      1. email to the approver (APPROVER_EMAIL),
 *      2. Salesforce bell notification to the approver's user,
 *      3. email to the subcontractor: "your account is pending approval".
 *  - Approval Status changes to "Approved":
 *      4. email to the subcontractor: "you're approved, you can log in to the app".
 *
 * Runs as a Queueable (after the trigger's transaction commits) so the
 * registration API has finished creating the account's Contact, whose email
 * the subcontractor emails go to.
 *
 * ASSUMPTIONS — check against the org before deploying:
 *  - Approval Status is Account.Approval_Status__c with values "Pending" / "Approved".
 *  - The subcontractor's registered email is on a Contact under the Account
 *    (see subcontractorEmails). If the registration API stores it on an
 *    Account field instead, read that field there.
 */
public with sharing class SubcontractorApprovalNotifier implements Queueable {
    public static final String APPROVAL_FIELD = 'Approval_Status__c';
    public static final String STATUS_PENDING = 'Pending';
    public static final String STATUS_APPROVED = 'Approved';

    public static final String APPROVER_EMAIL = 'rathoredeep2020@gmail.com';
    public static final String NOTIFICATION_TYPE = 'New_Subcontractor_Pending_Approval';
    private static final String SENDER_NAME = 'MG Bros Construction';

    public enum NotificationKind { PENDING, APPROVED }

    private final Set<Id> accountIds;
    private final NotificationKind kind;

    public SubcontractorApprovalNotifier(Set<Id> accountIds, NotificationKind kind) {
        this.accountIds = accountIds;
        this.kind = kind;
    }

    // ---- Trigger entry point -------------------------------------------------

    public static void handleAfterInsert(List<Account> newAccounts) {
        Set<Id> pending = new Set<Id>();
        for (Account acc : newAccounts) {
            if (acc.get(APPROVAL_FIELD) == STATUS_PENDING) {
                pending.add(acc.Id);
            }
        }
        enqueue(pending, NotificationKind.PENDING);
    }

    public static void handleAfterUpdate(List<Account> newAccounts, Map<Id, Account> oldMap) {
        Set<Id> approved = new Set<Id>();
        for (Account acc : newAccounts) {
            Object oldStatus = oldMap.get(acc.Id).get(APPROVAL_FIELD);
            if (acc.get(APPROVAL_FIELD) == STATUS_APPROVED && oldStatus != STATUS_APPROVED) {
                approved.add(acc.Id);
            }
        }
        enqueue(approved, NotificationKind.APPROVED);
    }

    @TestVisible
    private static List<NotificationKind> enqueuedKinds = new List<NotificationKind>();

    private static void enqueue(Set<Id> ids, NotificationKind kind) {
        if (!ids.isEmpty()) {
            enqueuedKinds.add(kind);
            System.enqueueJob(new SubcontractorApprovalNotifier(ids, kind));
        }
    }

    // ---- Queueable -------------------------------------------------------------

    public void execute(QueueableContext context) {
        Map<Id, Account> accounts = new Map<Id, Account>([SELECT Id, Name FROM Account WHERE Id IN :accountIds]);
        Map<Id, List<String>> emailsByAccount = subcontractorEmails(accounts.keySet());
        List<Messaging.SingleEmailMessage> emails = new List<Messaging.SingleEmailMessage>();

        for (Account acc : accounts.values()) {
            List<String> to = emailsByAccount.get(acc.Id);
            if (kind == NotificationKind.PENDING) {
                emails.add(approverEmail(acc));
                if (to != null) {
                    emails.add(buildEmail(to,
                        'Your MG Bros subcontractor account is pending approval',
                        'Thank you for registering with MG Bros Construction.\n\n'
                        + 'Your subcontractor account for ' + acc.Name + ' has been created and is pending approval. '
                        + 'We will email you as soon as it has been approved and you can log in to the app.\n\n'
                        + 'MG Bros Construction'));
                }
            } else if (to != null) {
                emails.add(buildEmail(to,
                    'Your MG Bros subcontractor account has been approved',
                    'Good news! Your subcontractor account for ' + acc.Name + ' has been approved.\n\n'
                    + 'You can now log in to the MG Bros app with the email and password you registered with.\n\n'
                    + 'MG Bros Construction'));
            }
        }

        if (!emails.isEmpty()) {
            // allOrNone = false: one bad address must not stop the other emails.
            Messaging.sendEmail(emails, false);
        }
        if (kind == NotificationKind.PENDING) {
            sendBellNotifications(accounts.values());
        }
    }

    // ---- Helpers ---------------------------------------------------------------

    /** The registered email(s) of each account: its Contacts' emails, oldest Contact first. */
    @TestVisible
    private static Map<Id, List<String>> subcontractorEmails(Set<Id> ids) {
        Map<Id, List<String>> result = new Map<Id, List<String>>();
        for (Contact c : [
            SELECT AccountId, Email FROM Contact
            WHERE AccountId IN :ids AND Email != null
            ORDER BY CreatedDate ASC
        ]) {
            // Only the first (the registering) Contact — later ones are added contacts.
            if (!result.containsKey(c.AccountId)) {
                result.put(c.AccountId, new List<String>{ c.Email });
            }
        }
        return result;
    }

    private static Messaging.SingleEmailMessage approverEmail(Account acc) {
        Messaging.SingleEmailMessage email = buildEmail(new List<String>{ APPROVER_EMAIL },
            'New subcontractor account waiting for approval: ' + acc.Name,
            'A new subcontractor has completed registration and is waiting for approval.\n\n'
            + 'Company: ' + acc.Name + '\n'
            + 'Record: ' + Url.getOrgDomainUrl().toExternalForm() + '/' + acc.Id + '\n\n'
            + 'Change the Approval Status to Approved to let them log in to the app.');
        return email;
    }

    private static Messaging.SingleEmailMessage buildEmail(List<String> to, String subject, String body) {
        Messaging.SingleEmailMessage email = new Messaging.SingleEmailMessage();
        email.setToAddresses(to);
        email.setSubject(subject);
        email.setPlainTextBody(body);
        email.setSenderDisplayName(SENDER_NAME);
        email.setSaveAsActivity(false);
        return email;
    }

    /** Salesforce bell notification "New subcontractor account is waiting for approval" to the approver's user. */
    private static void sendBellNotifications(List<Account> accounts) {
        List<CustomNotificationType> types = [
            SELECT Id FROM CustomNotificationType WHERE DeveloperName = :NOTIFICATION_TYPE LIMIT 1
        ];
        // Sandboxes append ".invalid" to user emails, hence the LIKE.
        String emailPattern = APPROVER_EMAIL + '%';
        Set<String> recipients = new Set<String>();
        for (User u : [SELECT Id FROM User WHERE Email LIKE :emailPattern AND IsActive = true]) {
            recipients.add(u.Id);
        }
        if (types.isEmpty() || recipients.isEmpty()) {
            System.debug(LoggingLevel.WARN, 'Subcontractor approval bell notification skipped: notification type or approver user not found.');
            return;
        }
        for (Account acc : accounts) {
            Messaging.CustomNotification notification = new Messaging.CustomNotification();
            notification.setNotificationTypeId(types[0].Id);
            notification.setTitle('New subcontractor waiting for approval');
            notification.setBody('New subcontractor account ' + acc.Name + ' is waiting for approval.');
            notification.setTargetId(acc.Id);
            try {
                notification.send(recipients);
            } catch (Exception e) {
                System.debug(LoggingLevel.ERROR, 'Subcontractor approval bell notification failed: ' + e.getMessage());
            }
        }
    }
}
