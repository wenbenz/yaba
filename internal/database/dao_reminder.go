package database

import (
	"context"
	"fmt"
	"time"
	yabav1 "yaba/gen/yaba/v1"

	"github.com/georgysavva/scany/v2/pgxscan"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

const listReminderCards = `
SELECT pm.id, pm.display_name, pm.cancel_by_date, u.email
FROM payment_method pm
JOIN user_profile u ON u.id = pm.owner
WHERE $1 = ANY(u.email_reminders)
  AND pm.cancel_by_date::date BETWEEN current_date AND current_date + 30
  AND pm.reminded_for IS DISTINCT FROM pm.cancel_by_date;
`

const setRemindedFor = `
UPDATE payment_method
SET reminded_for = $1
WHERE id = $2;
`

// ReminderCard is a payment method whose owner is due a reminder.
type ReminderCard struct {
	ID           uuid.UUID `db:"id"`
	DisplayName  string    `db:"display_name"`
	CancelByDate time.Time `db:"cancel_by_date"`
	Email        string    `db:"email"`
}

// ListReminderCards returns all users' cards to cancel within 30 days that they haven't been reminded of.
func ListReminderCards(ctx context.Context, pool *pgxpool.Pool) ([]*ReminderCard, error) {
	var cards []*ReminderCard

	err := pgxscan.Select(ctx, pool, &cards, listReminderCards, yabav1.EmailReminder_EMAIL_REMINDER_CANCEL_BY)
	if err != nil {
		return nil, fmt.Errorf("failed to list cards to remind about: %w", err)
	}

	return cards, nil
}

// SetRemindedFor records the cancel-by date that the card's owner was emailed about.
func SetRemindedFor(ctx context.Context, pool *pgxpool.Pool, id uuid.UUID, cancelBy time.Time) error {
	if _, err := pool.Exec(ctx, setRemindedFor, cancelBy, id); err != nil {
		return fmt.Errorf("failed to record reminder: %w", err)
	}

	return nil
}
