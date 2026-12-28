// Package reminder emails users before their cards renew.
package reminder

import (
	"context"
	"errors"
	"fmt"
	"log"
	"time"
	"yaba/internal/database"

	"github.com/jackc/pgx/v5/pgxpool"
)

// windowDays is how long before a renewal its reminder goes out.
const windowDays = 30

// SendFunc sends a plain-text email.
type SendFunc func(to, subject, body string) error

// Start sends due reminders now and then daily. It never returns.
func Start(pool *pgxpool.Pool, send SendFunc) {
	for ; ; time.Sleep(24 * time.Hour) {
		if err := Run(context.Background(), pool, send); err != nil {
			log.Println("failed to send reminders:", err)
		}
	}
}

// Run sends one reminder per renewal. Those that fail are due again on the next run.
func Run(ctx context.Context, pool *pgxpool.Pool, send SendFunc) error {
	cards, err := database.ListReminderCards(ctx, pool)
	if err != nil {
		return fmt.Errorf("failed to find due reminders: %w", err)
	}

	today := time.Now().UTC().Truncate(24 * time.Hour)
	errs := make([]error, len(cards))

	for i, card := range cards {
		errs[i] = remind(ctx, pool, send, card, today)
	}

	return errors.Join(errs...)
}

func remind(
	ctx context.Context,
	pool *pgxpool.Pool,
	send SendFunc,
	card *database.ReminderCard,
	today time.Time,
) error {
	// Cards renew yearly, so a past date stands for its next anniversary.
	renewal := card.CancelByDate
	for renewal.Before(today) {
		renewal = renewal.AddDate(1, 0, 0)
	}

	if renewal.After(today.AddDate(0, 0, windowDays)) || renewal.Equal(card.RemindedFor.Time) {
		return nil
	}

	date := renewal.Format("January 2, 2006")
	subject := fmt.Sprintf("%s renews on %s", card.DisplayName, date)
	body := fmt.Sprintf("Your card %q renews on %s. If you don't want to keep it, cancel it by then.\r\n\r\n"+
		"You can turn these reminders off in your YABA profile.", card.DisplayName, date)

	if err := send(card.Email, subject, body); err != nil {
		return err
	}

	if err := database.SetRemindedFor(ctx, pool, card.ID, renewal); err != nil {
		return fmt.Errorf("failed to mark reminder as sent: %w", err)
	}

	return nil
}
