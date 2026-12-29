package reminder_test

import (
	"database/sql"
	"errors"
	"testing"
	"time"
	yabav1 "yaba/gen/yaba/v1"
	"yaba/internal/ctxutil"
	"yaba/internal/database"
	"yaba/internal/model"
	"yaba/internal/reminder"
	"yaba/internal/test/helper"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
)

var errSend = errors.New("relay is down")

func TestRun(t *testing.T) {
	t.Parallel()

	pool := helper.GetTestPool()

	newUser := func(name string, reminders ...yabav1.EmailReminder) uuid.UUID {
		u := &model.User{
			ID:             uuid.New(),
			Username:       name,
			Email:          sql.NullString{String: name + "@example.com", Valid: true},
			EmailReminders: reminders,
		}
		require.NoError(t, database.CreateUser(t.Context(), pool, u))
		require.NoError(t, database.UpdateUser(t.Context(), pool, u)) // CreateUser doesn't store the email fields.

		return u.ID
	}

	// The UI stores local midnight, which is 05:00 UTC in Toronto.
	today := time.Now().UTC().Truncate(24 * time.Hour).Add(5 * time.Hour)
	newCard := func(owner uuid.UUID, name string, days int) *model.PaymentMethod {
		card := &model.PaymentMethod{
			ID:           uuid.New(),
			DisplayName:  name,
			CancelByDate: sql.NullTime{Time: today.AddDate(0, 0, days), Valid: true},
		}
		require.NoError(t, database.CreatePaymentMethod(ctxutil.WithUser(t.Context(), owner), pool, card))

		return card
	}

	in, out := newUser("in", yabav1.EmailReminder_EMAIL_REMINDER_CANCEL_BY), newUser("out")
	first := newCard(in, "today", 0)
	last := newCard(in, "in 30 days", 30)

	newCard(in, "yesterday", -1)
	newCard(in, "in 31 days", 31)
	newCard(out, "opted out", 7)

	email := func(card *model.PaymentMethod) string {
		return "in@example.com " + card.DisplayName + ": cancel by " + card.CancelByDate.Time.Format("January 2, 2006")
	}

	run := func(sendErr error) []string {
		var sent []string

		reminder.Run(t.Context(), pool, func(to, subject, _ string) error {
			sent = append(sent, to+" "+subject)

			return sendErr
		})

		return sent
	}

	due := []string{email(first), email(last)}
	require.ElementsMatch(t, due, run(errSend), "a failed send does not stop the others")
	require.ElementsMatch(t, due, run(nil), "failed sends are retried")
	require.Empty(t, run(nil), "one email per date")

	first.CancelByDate.Time = today.AddDate(0, 0, 1)
	require.NoError(t, database.UpdatePaymentMethod(ctxutil.WithUser(t.Context(), in), pool, first))
	require.Equal(t, []string{email(first)}, run(nil), "a new date is due again")
}
