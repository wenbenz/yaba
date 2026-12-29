package database

import (
	"context"
	"database/sql"
	"fmt"
	"time"
	yabav1 "yaba/gen/yaba/v1"

	"github.com/Masterminds/squirrel"
	"github.com/georgysavva/scany/v2/pgxscan"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ReminderCard is a payment method whose owner wants renewal reminders.
type ReminderCard struct {
	ID           uuid.UUID    `db:"id"`
	DisplayName  string       `db:"display_name"`
	CancelByDate time.Time    `db:"cancel_by_date"`
	RemindedFor  sql.NullTime `db:"reminded_for"`
	Email        string       `db:"email"`
}

// ListReminderCards returns every user's cards, not just the current user's.
func ListReminderCards(ctx context.Context, pool *pgxpool.Pool) ([]*ReminderCard, error) {
	query, args, err := squirrel.
		Select("pm.id", "pm.display_name", "pm.cancel_by_date", "pm.reminded_for", "u.email").
		From("payment_method pm").
		Join("user_profile u ON u.id = pm.owner").
		Where("? = ANY(u.email_reminders)", yabav1.EmailReminder_EMAIL_REMINDER_CARD_RENEWAL.String()).
		Where("pm.cancel_by_date IS NOT NULL").
		PlaceholderFormat(squirrel.Dollar).
		ToSql()
	if err != nil {
		return nil, fmt.Errorf("failed to build query: %w", err)
	}

	var cards []*ReminderCard
	if err = pgxscan.Select(ctx, pool, &cards, query, args...); err != nil {
		return nil, fmt.Errorf("failed to list cards to remind about: %w", err)
	}

	return cards, nil
}

// SetRemindedFor records the renewal that the card's owner was emailed about.
func SetRemindedFor(ctx context.Context, pool *pgxpool.Pool, id uuid.UUID, renewal time.Time) error {
	query, args, err := squirrel.Update("payment_method").
		Set("reminded_for", renewal).
		Where(squirrel.Eq{"id": id}).
		PlaceholderFormat(squirrel.Dollar).
		ToSql()
	if err != nil {
		return fmt.Errorf("failed to build query: %w", err)
	}

	if _, err = pool.Exec(ctx, query, args...); err != nil {
		return fmt.Errorf("failed to record reminder: %w", err)
	}

	return nil
}
