-- The cancel-by date the owner was last emailed about.
ALTER TABLE payment_method ADD COLUMN reminded_for TIMESTAMP;
