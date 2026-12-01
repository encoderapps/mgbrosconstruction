@IsTest
private class SubcontractorApprovalNotifierTest {
    private static Account newSubcontractor(String status) {
        Account acc = new Account(Name = 'Test Sub Co');
        acc.put(SubcontractorApprovalNotifier.APPROVAL_FIELD, status);
        return acc;
    }

    @IsTest
    static void pendingAccountQueuesPendingNotifications() {
        Test.startTest();
        insert newSubcontractor(SubcontractorApprovalNotifier.STATUS_PENDING);
        Test.stopTest(); // runs the queued job (emails + bell notification)

        System.assertEquals(
            new List<SubcontractorApprovalNotifier.NotificationKind>{ SubcontractorApprovalNotifier.NotificationKind.PENDING },
            SubcontractorApprovalNotifier.enqueuedKinds
        );
    }

    @IsTest
    static void approvingAccountQueuesApprovedEmailOnce() {
        Account acc = new Account(Name = 'Test Sub Co');
        insert acc; // no status: nothing queued
        insert new Contact(AccountId = acc.Id, LastName = 'Sub', Email = 'sub@example.com');

        Test.startTest();
        acc.put(SubcontractorApprovalNotifier.APPROVAL_FIELD, SubcontractorApprovalNotifier.STATUS_APPROVED);
        update acc;
        // Saving again while already Approved must not send a second email.
        update acc;
        Test.stopTest();

        System.assertEquals(
            new List<SubcontractorApprovalNotifier.NotificationKind>{ SubcontractorApprovalNotifier.NotificationKind.APPROVED },
            SubcontractorApprovalNotifier.enqueuedKinds
        );
    }

    @IsTest
    static void accountWithoutPendingStatusQueuesNothing() {
        insert new Account(Name = 'Customer Co');
        System.assert(SubcontractorApprovalNotifier.enqueuedKinds.isEmpty());
    }

    @IsTest
    static void subcontractorEmailIsFirstContact() {
        Account acc = new Account(Name = 'Test Sub Co');
        insert acc;
        insert new Contact(AccountId = acc.Id, LastName = 'Sub', Email = 'sub@example.com');
        Map<Id, List<String>> emails = SubcontractorApprovalNotifier.subcontractorEmails(new Set<Id>{ acc.Id });
        System.assertEquals('sub@example.com', emails.get(acc.Id)[0]);
    }
}
