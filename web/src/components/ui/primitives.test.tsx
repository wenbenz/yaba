import { act, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { expect, it } from "vitest";
import { Button } from "./button";
import { Card, CardContent, CardHeader, CardTitle } from "./card";
import { Checkbox } from "./checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog";
import { Input } from "./input";
import { Label } from "./label";
import { Select } from "./select";
import { Toaster } from "./sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

it("renders the palette primitives and shows a toast", async () => {
  render(
    <>
      <Card>
        <CardHeader>
          <CardTitle>Card title</CardTitle>
        </CardHeader>
        <CardContent>Card content</CardContent>
      </Card>
      <Tabs defaultValue="one">
        <TabsList>
          <TabsTrigger value="one">One</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
      </Tabs>
      <Checkbox id="agree" />
      <Label htmlFor="agree">Agree</Label>
      <Select aria-label="Fruit" defaultValue="apple">
        <option value="apple">Apple</option>
      </Select>
      <Dialog defaultOpen>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dialog title</DialogTitle>
            <DialogDescription>Dialog description</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
      <Input aria-label="Name" />
      <Button variant="outline" size="sm">
        Go
      </Button>
      <Toaster />
    </>,
  );

  expect(screen.getByText("First panel")).toBeInTheDocument();
  expect(screen.getByLabelText("Fruit", { selector: "select" })).toHaveValue(
    "apple",
  );
  expect(screen.getByText("Dialog title")).toBeInTheDocument();
  act(() => {
    toast("Saved");
  });
  expect(await screen.findByText("Saved")).toBeInTheDocument();
});
