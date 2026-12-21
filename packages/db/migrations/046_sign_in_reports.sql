-- A sign-in concern contains no device, contact or login data. Existing case
-- assignment, evidence isolation, deadlines and report receipts still apply.
ALTER TABLE safety_reports DROP CONSTRAINT safety_reports_category_check;
ALTER TABLE safety_reports ADD CONSTRAINT safety_reports_category_check
  CHECK (category IN ('impersonation','harassment','scam','other','unfamiliar_sign_in'));
