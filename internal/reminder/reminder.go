// Package reminder emails users before their cards' cancel-by dates.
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

// Run sends all due reminders. Those that fail are due again on the next run.
func Run(ctx context.Context, pool *pgxpool.Pool, send SendFunc) error {
	cards, err := database.ListReminderCards(ctx, pool)
	if err != nil {
		return fmt.Errorf("failed to find due reminders: %w", err)
	}

	errs := make([]error, len(cards))
	for i, card := range cards {
		errs[i] = remind(ctx, pool, send, card)
	}

	return errors.Join(errs...)
}

func remind(ctx context.Context, pool *pgxpool.Pool, send SendFunc, card *database.ReminderCard) error {
	date := card.CancelByDate.Format("January 2, 2006")
	subject := fmt.Sprintf("%s: cancel by %s", card.DisplayName, date)
	body := fmt.Sprintf("If you don't want to keep your card %q, cancel it by %s.\r\n\r\n"+
		"You can turn these reminders off in your YABA profile.", card.DisplayName, date)

	if err := send(card.Email, subject, body); err != nil {
		return err
	}

	if err := database.SetRemindedFor(ctx, pool, card.ID, card.CancelByDate); err != nil {
		return fmt.Errorf("failed to mark reminder as sent: %w", err)
	}

	return nil
}
