// Package reminder emails users before their cards' cancel-by dates.
package reminder

import (
	"context"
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
	for {
		Run(context.Background(), pool, send)
		time.Sleep(24 * time.Hour)
	}
}

// Run sends all due reminders. Those that fail are due again on the next run.
func Run(ctx context.Context, pool *pgxpool.Pool, send SendFunc) {
	cards, err := database.ListReminderCards(ctx, pool)
	if err != nil {
		log.Println("failed to find due reminders:", err)

		return
	}

	for _, card := range cards {
		if err := remind(ctx, pool, send, card); err != nil {
			log.Printf("failed to remind about card %q: %v", card.DisplayName, err)
		}
	}
}

func remind(ctx context.Context, pool *pgxpool.Pool, send SendFunc, card *database.ReminderCard) error {
	date := card.CancelByDate.Format("January 2, 2006")
	subject := fmt.Sprintf("%s: cancel by %s", card.DisplayName, date)
	body := fmt.Sprintf("If you don't want to keep your card %q, cancel it by %s.\n\n"+
		"You can turn these reminders off in your YABA profile.", card.DisplayName, date)

	if err := send(card.Email, subject, body); err != nil {
		return err
	}

	if err := database.SetRemindedFor(ctx, pool, card.ID, card.CancelByDate); err != nil {
		return fmt.Errorf("failed to mark reminder as sent: %w", err)
	}

	return nil
}
