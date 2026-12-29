package database_test

import (
	"database/sql"
	"testing"
	"time"
	yabav1 "yaba/gen/yaba/v1"
	"yaba/internal/ctxutil"
	"yaba/internal/database"
	"yaba/internal/model"
	"yaba/internal/test/helper"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
)

func TestListReminderCards(t *testing.T) {
	t.Parallel()

	pool := helper.GetTestPool()

	// The UI stores local midnight, which is 05:00 UTC in Toronto.
	today := time.Now().UTC().Truncate(24 * time.Hour).Add(5 * time.Hour)
	dates := map[string]time.Time{
		"no date":    {},
		"yesterday":  today.AddDate(0, 0, -1),
		"today":      today,
		"in 30 days": today.AddDate(0, 0, 30),
		"in 31 days": today.AddDate(0, 0, 31),
	}

	for username, reminders := range map[string][]yabav1.EmailReminder{
		"opted-in":  {yabav1.EmailReminder_EMAIL_REMINDER_CANCEL_BY},
		"opted-out": nil,
	} {
		user := &model.User{
			ID:             uuid.New(),
			Username:       username,
			Email:          sql.NullString{String: username + "@example.com", Valid: true},
			EmailReminders: reminders,
		}
		require.NoError(t, database.CreateUser(t.Context(), pool, user))
		require.NoError(t, database.UpdateUser(t.Context(), pool, user)) // CreateUser doesn't store the email fields.

		for name, date := range dates {
			card := &model.PaymentMethod{
				ID:           uuid.New(),
				DisplayName:  username + ": " + name,
				CancelByDate: toNullTime(date),
			}
			require.NoError(t, database.CreatePaymentMethod(ctxutil.WithUser(t.Context(), user.ID), pool, card))
		}
	}

	cards, err := database.ListReminderCards(t.Context(), pool)
	require.NoError(t, err)
	require.Len(t, cards, 2)
	require.ElementsMatch(t, []string{"opted-in: today", "opted-in: in 30 days"},
		[]string{cards[0].DisplayName, cards[1].DisplayName})

	require.NoError(t, database.SetRemindedFor(t.Context(), pool, cards[0].ID, cards[0].CancelByDate))
	require.NoError(t, database.SetRemindedFor(t.Context(), pool, cards[1].ID, cards[1].CancelByDate.AddDate(-1, 0, 0)))

	due, err := database.ListReminderCards(t.Context(), pool)
	require.NoError(t, err)
	require.Equal(t, cards[1:], due, "only a card reminded for another date is due again")
}
