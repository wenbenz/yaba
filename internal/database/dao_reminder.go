package database

import (
	"context"
	"fmt"
	"time"
	yabav1 "yaba/gen/yaba/v1"

	"github.com/Masterminds/squirrel"
	"github.com/georgysavva/scany/v2/pgxscan"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ReminderCard is a payment method whose owner is due a reminder.
type ReminderCard struct {
	ID           uuid.UUID `db:"id"`
	DisplayName  string    `db:"display_name"`
	CancelByDate time.Time `db:"cancel_by_date"`
	Email        string    `db:"email"`
}

// ListReminderCards returns all users' cards to cancel within 30 days that they haven't been reminded of.
func ListReminderCards(ctx context.Context, pool *pgxpool.Pool) ([]*ReminderCard, error) {
	query, args, err := squirrel.
		Select("pm.id", "pm.display_name", "pm.cancel_by_date", "u.email").
		From("payment_method pm").
		Join("user_profile u ON u.id = pm.owner").
		Where("? = ANY(u.email_reminders)", yabav1.EmailReminder_EMAIL_REMINDER_CARD_RENEWAL.String()).
		Where("pm.cancel_by_date BETWEEN current_date AND current_date + 30").
		Where("pm.reminded_for IS DISTINCT FROM pm.cancel_by_date").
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

// SetRemindedFor records the cancel-by date that the card's owner was emailed about.
func SetRemindedFor(ctx context.Context, pool *pgxpool.Pool, id uuid.UUID, cancelBy time.Time) error {
	query, args, err := squirrel.Update("payment_method").
		Set("reminded_for", cancelBy).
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
