ALTER TABLE user_profile ADD COLUMN email_reminders BOOLEAN NOT NULL DEFAULT FALSE;
-- The renewal the owner was last emailed about.
ALTER TABLE payment_method ADD COLUMN reminded_for TIMESTAMP;
