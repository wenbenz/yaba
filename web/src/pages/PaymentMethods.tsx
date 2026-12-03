import {
  timestampDate,
  timestampFromDate,
  type Timestamp,
} from "@bufbuild/protobuf/wkt";
import { useMutation, useQuery } from "@connectrpc/connect-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { createColumnHelper } from "@tanstack/react-table";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "../components/ui/button";
import { DataTable, type DataTableFeatures } from "../components/ui/data-table";
import { DatePicker } from "../components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../components/ui/form";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import {
  PaymentMethodService,
  type PaymentMethod,
} from "../gen/yaba/v1/payment_method_pb";
import {
  RewardCardService,
  type RewardCard,
} from "../gen/yaba/v1/reward_card_pb";

const schema = z.object({
  displayName: z.string().min(1, "Required"),
  cardTypeId: z.string().min(1, "Choose a card"),
  acquiredDate: z.date().optional(),
  cancelByDate: z.date().optional(),
});

const helper = createColumnHelper<DataTableFeatures, PaymentMethod>();
const label = (c: RewardCard) => `${c.issuer} ${c.name}`;
const date = (ts?: Timestamp) => ts && timestampDate(ts).toLocaleDateString();
const onError = (e: Error) => toast.error(e.message);
const item = (name: string, control: ReactNode) => (
  <FormItem>
    <FormLabel>{name}</FormLabel>
    <FormControl>{control}</FormControl>
    <FormMessage />
  </FormItem>
);

export default function PaymentMethods() {
  const [editing, setEditing] = useState<PaymentMethod>();
  const list = useQuery(PaymentMethodService.method.listPaymentMethods);
  const cards =
    useQuery(RewardCardService.method.listRewardCards, { limit: 1000 }).data
      ?.rewardCards ?? [];
  const del = useMutation(PaymentMethodService.method.deletePaymentMethod, {
    onSuccess: () => list.refetch(),
    onError,
  });
  const columns = helper.columns([
    helper.accessor("displayName", { header: "Name" }),
    helper.display({
      id: "card",
      header: "Card",
      cell: ({ row }) => {
        const card = cards.find((c) => c.id === row.original.cardTypeId);
        return card && label(card);
      },
    }),
    helper.display({
      id: "acquired",
      header: "Acquired",
      cell: ({ row }) => date(row.original.acquiredDate),
    }),
    helper.display({
      id: "cancelBy",
      header: "Cancel by",
      cell: ({ row }) => date(row.original.cancelByDate),
    }),
    helper.display({
      id: "actions",
      cell: ({ row }) => (
        <>
          <Button variant="ghost" onClick={() => setEditing(row.original)}>
            Edit
          </Button>
          <Button
            variant="ghost"
            onClick={() => del.mutate({ id: row.original.id })}
          >
            Delete
          </Button>
        </>
      ),
    }),
  ]);

  return (
    <>
      <h1>Payment methods</h1>
      <DataTable
        columns={columns}
        data={list.data?.paymentMethods ?? []}
        loading={list.isPending}
        error={list.error}
      />
      {editing && (
        <EditDialog
          pm={editing}
          cards={cards}
          onClose={() => setEditing(undefined)}
          onSaved={list.refetch}
        />
      )}
    </>
  );
}

function EditDialog({
  pm,
  cards,
  onClose,
  onSaved,
}: {
  pm: PaymentMethod;
  cards: RewardCard[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: pm.displayName,
      cardTypeId: pm.cardTypeId,
      acquiredDate: pm.acquiredDate && timestampDate(pm.acquiredDate),
      cancelByDate: pm.cancelByDate && timestampDate(pm.cancelByDate),
    },
  });
  const update = useMutation(PaymentMethodService.method.updatePaymentMethod, {
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError,
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit payment method</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form
            className="grid gap-4"
            onSubmit={form.handleSubmit((v) =>
              update.mutate({
                id: pm.id,
                ...v,
                acquiredDate:
                  v.acquiredDate && timestampFromDate(v.acquiredDate),
                cancelByDate:
                  v.cancelByDate && timestampFromDate(v.cancelByDate),
              }),
            )}
          >
            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => item("Display name", <Input {...field} />)}
            />
            <FormField
              control={form.control}
              name="cardTypeId"
              render={({ field }) =>
                item(
                  "Card",
                  <Select {...field}>
                    <option value="">Choose a card</option>
                    {cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {label(c)}
                      </option>
                    ))}
                  </Select>,
                )
              }
            />
            <FormField
              control={form.control}
              name="acquiredDate"
              render={({ field }) =>
                item(
                  "Acquired",
                  <DatePicker value={field.value} onChange={field.onChange} />,
                )
              }
            />
            <FormField
              control={form.control}
              name="cancelByDate"
              render={({ field }) =>
                item(
                  "Cancel by",
                  <DatePicker value={field.value} onChange={field.onChange} />,
                )
              }
            />
            <Button type="submit">Save</Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
