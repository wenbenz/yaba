package model

import (
	"database/sql"

	"github.com/google/uuid"

	yabav1 "yaba/gen/yaba/v1"
)

type User struct {
	ID             uuid.UUID              `db:"id"`
	Username       string                 `db:"username"`
	PasswordHash   []byte                 `db:"password_hash"`
	Email          sql.NullString         `db:"email"`
	EmailReminders []yabav1.EmailReminder `db:"email_reminders"`
}
