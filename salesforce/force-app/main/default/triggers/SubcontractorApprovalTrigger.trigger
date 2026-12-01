trigger SubcontractorApprovalTrigger on Account (after insert, after update) {
    if (Trigger.isInsert) {
        SubcontractorApprovalNotifier.handleAfterInsert(Trigger.new);
    } else {
        SubcontractorApprovalNotifier.handleAfterUpdate(Trigger.new, Trigger.oldMap);
    }
}
