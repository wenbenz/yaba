import type { ConnectError } from "@connectrpc/connect";
import { useMutation, useQuery } from "@connectrpc/connect-query";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { UserService } from "../gen/yaba/v1/user_pb";

const onError = (e: ConnectError) => toast.error(e.rawMessage);

export default function Profile() {
  const { data } = useQuery(UserService.method.getProfile);
  const email = data?.profile?.email;
  const updateProfile = useMutation(UserService.method.updateProfile, {
    onSuccess: () => toast.success("Email updated"),
    onError,
  });
  const changePassword = useMutation(UserService.method.changePassword, {
    onError,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6">
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            updateProfile.mutate({
              email: new FormData(e.currentTarget).get("email") as string,
            });
          }}
        >
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            disabled={!data}
            key={email}
            defaultValue={email}
          />
          <Button type="submit">Update email</Button>
        </form>
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const { currentPassword, newPassword, confirm } =
              Object.fromEntries(new FormData(form)) as Record<string, string>;
            if (newPassword !== confirm) {
              toast.error("Passwords do not match");
              return;
            }
            changePassword.mutate(
              { currentPassword, newPassword },
              {
                onSuccess: () => {
                  form.reset();
                  toast.success("Password changed");
                },
              },
            );
          }}
        >
          <Label htmlFor="currentPassword">Current password</Label>
          <Input
            id="currentPassword"
            name="currentPassword"
            type="password"
            required
          />
          <Label htmlFor="newPassword">New password</Label>
          <Input id="newPassword" name="newPassword" type="password" required />
          <Label htmlFor="confirm">Confirm password</Label>
          <Input id="confirm" name="confirm" type="password" required />
          <Button type="submit">Change password</Button>
        </form>
      </CardContent>
    </Card>
  );
}
