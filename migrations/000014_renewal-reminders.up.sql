-- EmailReminder names, from proto/yaba/v1/user.proto.
ALTER TABLE user_profile ADD COLUMN email_reminders TEXT[] NOT NULL DEFAULT '{}';
-- The cancel-by date the owner was last emailed about.
ALTER TABLE payment_method ADD COLUMN reminded_for TIMESTAMP;
