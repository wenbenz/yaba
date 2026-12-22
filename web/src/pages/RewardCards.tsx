import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import {
  createConnectQueryKey,
  useMutation,
  useQuery,
} from "@connectrpc/connect-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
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
  DialogTrigger,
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
import { Label } from "../components/ui/label";
import { PaymentMethodService } from "../gen/yaba/v1/payment_method_pb";
import {
  RewardCardService,
  type RewardCard,
} from "../gen/yaba/v1/reward_card_pb";

const required = z.string().min(1, "Required");
const cardSchema = z.object({
  name: required,
  issuer: required,
  region: required,
  rewardType: required,
  categories: z.array(z.object({ category: required, rate: required })),
});

type CardValues = z.infer<typeof cardSchema>;

const filterFields = [
  ["issuer", "Issuer"],
  ["name", "Name"],
  ["region", "Region"],
] as const;

const cardFields = [
  ["name", "Name"],
  ["issuer", "Issuer"],
  ["region", "Region"],
  ["rewardType", "Reward type"],
] as const;

const helper = createColumnHelper<DataTableFeatures, RewardCard>();

const onError = (e: Error) => toast.error(e.message);

export default function RewardCards() {
  const [filters, setFilters] = useState({ issuer: "", name: "", region: "" });
  const [card, setCard] = useState<RewardCard>();
  const [creating, setCreating] = useState(false);
  const { data, isPending, error } = useQuery(
    RewardCardService.method.listRewardCards,
    filters,
  );

  const columns = helper.columns([
    helper.accessor("issuer", { header: "Issuer" }),
    helper.accessor("name", { header: "Name" }),
    helper.accessor("region", { header: "Region" }),
    helper.accessor("rewardType", { header: "Reward type" }),
    helper.accessor(
      (c) => c.categories.map((x) => `${x.category} ${x.rate}x`).join(", "),
      { id: "categories", header: "Categories" },
    ),
    helper.display({
      id: "add",
      cell: ({ row }) => (
        <Button size="sm" onClick={() => setCard(row.original)}>
          Add
        </Button>
      ),
    }),
  ]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-2 md:flex-nowrap">
        {filterFields.map(([key, label]) => (
          <Label key={key}>
            {label}
            <Input
              value={filters[key]}
              onChange={(e) =>
                setFilters({ ...filters, [key]: e.target.value })
              }
            />
          </Label>
        ))}
        <Dialog open={creating} onOpenChange={setCreating}>
          <DialogTrigger asChild>
            <Button>New card</Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>New reward card</DialogTitle>
            </DialogHeader>
            <CreateCardForm onDone={() => setCreating(false)} />
          </DialogContent>
        </Dialog>
      </div>
      <DataTable
        columns={columns}
        data={data?.rewardCards ?? []}
        loading={isPending}
        error={error}
      />
      <Dialog open={!!card} onOpenChange={() => setCard(undefined)}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{`Add ${card?.issuer} ${card?.name}`}</DialogTitle>
          </DialogHeader>
          {card && (
            <AddPaymentMethodForm
              card={card}
              onDone={() => setCard(undefined)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreateCardForm({ onDone }: { onDone: () => void }) {
  const form = useForm<CardValues>({
    resolver: zodResolver(cardSchema),
    defaultValues: {
      name: "",
      issuer: "",
      region: "",
      rewardType: "",
      categories: [],
    },
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "categories",
  });
  const queryClient = useQueryClient();
  const { mutate } = useMutation(RewardCardService.method.createRewardCard, {
    onSuccess: () => {
      toast.success("Card created");
      queryClient.invalidateQueries({
        queryKey: createConnectQueryKey({
          schema: RewardCardService.method.listRewardCards,
          cardinality: "finite",
        }),
      });
      onDone();
    },
    onError,
  });

  return (
    <Form {...form}>
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit((v) =>
          mutate({
            ...v,
            categories: v.categories.map((c) => ({
              ...c,
              rate: Number(c.rate),
            })),
          }),
        )}
      >
        {cardFields.map(([name, label]) => (
          <FormField
            key={name}
            control={form.control}
            name={name}
            render={({ field }) => (
              <FormItem>
                <FormLabel>{label}</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
        {fields.map((f, i) => (
          <div key={f.id} className="flex items-end gap-2">
            <FormField
              control={form.control}
              name={`categories.${i}.category`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name={`categories.${i}.rate`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Rate</FormLabel>
                  <FormControl>
                    <Input type="number" step="any" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="button" variant="outline" onClick={() => remove(i)}>
              Remove
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => append({ category: "", rate: "" })}
        >
          Add category
        </Button>
        <Button type="submit">Create</Button>
      </form>
    </Form>
  );
}

function AddPaymentMethodForm({
  card,
  onDone,
}: {
  card: RewardCard;
  onDone: () => void;
}) {
  const [displayName, setDisplayName] = useState("");
  const [acquired, setAcquired] = useState<Date>();
  const [cancelBy, setCancelBy] = useState<Date>();
  const { mutate } = useMutation(
    PaymentMethodService.method.createPaymentMethod,
    {
      onSuccess: () => {
        toast.success("Payment method added");
        onDone();
      },
      onError,
    },
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        mutate({
          cardTypeId: card.id,
          displayName: displayName || undefined,
          acquiredDate: acquired && timestampFromDate(acquired),
          cancelByDate: cancelBy && timestampFromDate(cancelBy),
        });
      }}
    >
      <Label>
        Display name
        <Input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
      </Label>
      <Label htmlFor="acquired">Acquired date</Label>
      <DatePicker id="acquired" value={acquired} onChange={setAcquired} />
      <Label htmlFor="cancel-by">Cancel-by date</Label>
      <DatePicker id="cancel-by" value={cancelBy} onChange={setCancelBy} />
      <Button type="submit">Save</Button>
    </form>
  );
}
