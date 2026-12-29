package reminder_test

import (
	"database/sql"
	"errors"
	"strings"
	"testing"
	"time"
	yabav1 "yaba/gen/yaba/v1"
	"yaba/internal/ctxutil"
	"yaba/internal/database"
	"yaba/internal/model"
	"yaba/internal/reminder"
	"yaba/internal/test/helper"
	"yaba/internal/user"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
)

var errSend = errors.New("relay is down")

func TestRun(t *testing.T) {
	t.Parallel()

	pool := helper.GetTestPool()

	newUser := func(name string, reminders ...string) uuid.UUID {
		id, err := user.CreateNewUser(t.Context(), pool, name, "password")
		require.NoError(t, err)

		u, err := database.GetUserByID(t.Context(), pool, *id)
		require.NoError(t, err)

		u.Email = sql.NullString{String: name + "@example.com", Valid: true}
		u.EmailReminders = append(u.EmailReminders, reminders...)
		require.NoError(t, database.UpdateUser(t.Context(), pool, u))

		return *id
	}
	today := time.Now().UTC().Truncate(24 * time.Hour)
	newCard := func(owner uuid.UUID, name string, cancelBy time.Time) *model.PaymentMethod {
		card := &model.PaymentMethod{
			ID:           uuid.New(),
			DisplayName:  name,
			CancelByDate: sql.NullTime{Time: cancelBy, Valid: true},
		}
		require.NoError(t, database.CreatePaymentMethod(ctxutil.WithUser(t.Context(), owner), pool, card))

		return card
	}

	in, out := newUser("in", yabav1.EmailReminder_EMAIL_REMINDER_CARD_RENEWAL.String()), newUser("out")
	soon := newCard(in, "soon", today.AddDate(0, 0, 7))
	newCard(in, "past", today.AddDate(-2, 0, 7))
	newCard(in, "later", today.AddDate(0, 0, 60))
	newCard(out, "opted out", today.AddDate(0, 0, 7))

	var sent []string

	send := func(to, subject, _ string) error {
		name, _, _ := strings.Cut(subject, " renews on ")
		sent = append(sent, to+" "+name)

		return nil
	}

	require.ErrorIs(t, reminder.Run(t.Context(), pool, func(_, _, _ string) error { return errSend }), errSend)

	require.NoError(t, reminder.Run(t.Context(), pool, send))
	require.ElementsMatch(t, []string{"in@example.com soon", "in@example.com past"}, sent, "failed sends are retried")

	sent = nil

	require.NoError(t, reminder.Run(t.Context(), pool, send))
	require.Empty(t, sent, "one reminder per renewal")

	soon.CancelByDate.Time = today.AddDate(0, 0, 8)
	require.NoError(t, database.UpdatePaymentMethod(ctxutil.WithUser(t.Context(), in), pool, soon))
	require.NoError(t, reminder.Run(t.Context(), pool, send))
	require.Equal(t, []string{"in@example.com soon"}, sent, "a new date gets its own reminder")
}
