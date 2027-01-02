-- EmailReminder numbers, from proto/yaba/v1/user.proto.
ALTER TABLE user_profile ADD COLUMN email_reminders INTEGER[];
