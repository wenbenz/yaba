import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { useMutation } from "@connectrpc/connect-query";
import { Trash2Icon } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { ExpenditureService } from "../gen/yaba/v1/expenditure_pb";
import { parseMoney } from "../lib/money";
import { accept, readDrafts, type Draft } from "../lib/upload";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select } from "./ui/select";
import { Table, TableCell, TableHead, TableRow } from "./ui/table";

const fields: {
  key: keyof Draft;
  label: string;
  className: string;
  type?: string;
  required?: boolean;
}[] = [
  {
    key: "date",
    label: "Date",
    className: "w-36",
    type: "date",
    required: true,
  },
  { key: "name", label: "Name", className: "min-w-48", required: true },
  {
    key: "amount",
    label: "Amount",
    className: "w-28 text-right",
    required: true,
  },
  { key: "budgetCategory", label: "Budget category", className: "w-36" },
  { key: "rewardCategory", label: "Reward category", className: "w-36" },
  { key: "comment", label: "Comment", className: "min-w-32" },
];

// Pick a file, check and edit its rows, then upload them.
export function UploadFile({
  methodOptions,
  onUploaded,
}: {
  methodOptions: ReactNode;
  onUploaded: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [drafts, setDrafts] = useState<(Draft & { id: number })[]>();
  const close = () => {
    setFile(undefined);
    setDrafts(undefined);
  };
  const create = useMutation(ExpenditureService.method.createExpenditures, {
    onSuccess: () => {
      toast.success("Expenditures uploaded");
      close();
      onUploaded();
    },
    onError: (e) => toast.error(e.message),
  });

  function select(picked: File) {
    setFile(picked);
    setDrafts(undefined);
    readDrafts(picked)
      .then((rows) => setDrafts(rows.map((row, id) => ({ ...row, id }))))
      .catch((e: Error) => {
        toast.error(e.message);
        close();
      });
  }

  // The inputs keep their own values, so editing stays fast on long statements.
  function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const column = (key: string) => form.getAll(key) as string[];
    const [names, amounts, budgets, rewards, comments] = [
      "name",
      "amount",
      "budgetCategory",
      "rewardCategory",
      "comment",
    ].map(column);
    create.mutate({
      expenditures: column("date").map((date, i) => ({
        date: timestampFromDate(new Date(date)),
        name: names[i],
        amount: parseMoney(amounts[i]),
        budgetCategory: budgets[i],
        rewardCategory: rewards[i],
        comment: comments[i],
        paymentMethodId: form.get("paymentMethodId") as string,
        source: file!.name,
      })),
    });
  }

  return (
    <>
      <Button onClick={() => input.current!.click()}>Upload file</Button>
      <input
        ref={input}
        type="file"
        aria-label="File to upload"
        accept={accept}
        hidden
        onChange={(e) => {
          const [picked] = e.target.files!;
          e.target.value = "";
          if (picked) select(picked);
        }}
      />
      <Dialog open={!!file} onOpenChange={close}>
        <DialogContent
          className="sm:max-w-6xl"
          // A stray click must not throw away edits.
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Upload {file?.name}</DialogTitle>
            <DialogDescription>
              {drafts
                ? `${drafts.length} rows. Fix anything that looks wrong. Nothing is saved until you upload.`
                : "Reading the file…"}
            </DialogDescription>
          </DialogHeader>
          {(!drafts || create.isPending) && (
            <div
              role="progressbar"
              aria-label={drafts ? "Uploading" : "Reading"}
              className="h-2 overflow-hidden rounded-full bg-secondary"
            >
              <div className="h-full w-1/3 animate-[slide_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
            </div>
          )}
          {drafts && (
            <form onSubmit={upload} className="flex min-w-0 flex-col gap-4">
              <Label>
                Payment method
                <Select name="paymentMethodId">
                  <option value="">None</option>
                  {methodOptions}
                </Select>
              </Label>
              <div className="max-h-[55dvh] overflow-auto rounded-md border">
                <Table>
                  <thead className="sticky top-0 z-10 bg-background">
                    <TableRow>
                      {fields.map((f) => (
                        <TableHead key={f.key}>{f.label}</TableHead>
                      ))}
                      <TableHead />
                    </TableRow>
                  </thead>
                  <tbody>
                    {drafts.map((draft) => (
                      <TableRow key={draft.id}>
                        {fields.map(({ key, label, className, ...props }) => (
                          <TableCell key={key}>
                            <Input
                              name={key}
                              aria-label={label}
                              defaultValue={draft[key]}
                              {...(key === "amount" && {
                                inputMode: "decimal",
                                pattern: String.raw`-?\$?(\d[\d,]*(\.\d{0,2})?|\.\d{1,2})`,
                                title: "An amount such as 12.34",
                              })}
                              className={`invalid:border-destructive ${className}`}
                              {...props}
                            />
                          </TableCell>
                        ))}
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${draft.name}`}
                            onClick={() =>
                              setDrafts(drafts.filter((d) => d !== draft))
                            }
                          >
                            <Trash2Icon />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </tbody>
                </Table>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={close}>
                  Cancel
                </Button>
                <Button disabled={!drafts.length || create.isPending}>
                  Upload
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
