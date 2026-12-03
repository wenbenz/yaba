import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";

export default function Auth({ register }: { register?: boolean }) {
  const title = register ? "Register" : "Sign in";
  const navigate = useNavigate();
  const [error, setError] = useState<string>();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const res = await fetch(`/api/${register ? "register" : "login"}`, {
      method: "POST",
      body: new URLSearchParams(new FormData(e.currentTarget) as never),
    });
    if (res.ok) return navigate("/");
    setError(
      res.status === 409
        ? "Account with this username already exists."
        : `${title} failed.`,
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 [&_a]:underline">
          <form className="grid gap-4" onSubmit={submit}>
            <Label className="grid gap-2">
              Username
              <Input name="username" required />
            </Label>
            <Label className="grid gap-2">
              Password
              <Input name="password" type="password" required />
            </Label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button>{title}</Button>
          </form>
          {register && (
            <p className="text-sm text-muted-foreground">
              By signing up, you agree to our{" "}
              <Link to="/terms">Terms of Service</Link> and{" "}
              <Link to="/privacy">Privacy Policy</Link>
            </p>
          )}
          <Link className="text-sm" to={register ? "/login" : "/register"}>
            {register ? "Already have an account?" : "Don't have an account?"}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
