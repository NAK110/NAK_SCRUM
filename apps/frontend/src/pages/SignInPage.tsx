import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { devUsers } from "@nak/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { authClient, configQuery } from "@/lib/api";
import { signInErrorMessage } from "@/lib/refusal-messages";

export function SignInPage({ error }: { error: string | undefined }) {
  const { data: config } = useQuery(configQuery);
  const message = signInErrorMessage(error);

  return (
    <main className="flex min-h-dvh items-center justify-center p-6 text-sm">
      <Card className="w-full max-w-sm gap-6 p-8 text-center">
        <div className="space-y-2">
          <span aria-hidden="true" className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground">
            {config?.appName.charAt(0)}
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">{config?.appName}</h1>
          <p className="text-muted-foreground">Sign in with the Google account you were invited with.</p>
        </div>
        {message && (
          <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
            {message}
          </p>
        )}
        <Button
          size="lg"
          onClick={() =>
            authClient.signIn.social({
              provider: "google",
              callbackURL: "/",
              errorCallbackURL: "/sign-in",
            })
          }
        >
          Sign in with Google
        </Button>
        {config?.testSignIn && <DevSignIn />}
      </Card>
    </main>
  );
}

function DevSignIn() {
  const [failed, setFailed] = useState(false);

  async function signInAs(email: string, name: string) {
    const { error } = await authClient.$fetch("/test/sign-in", { method: "POST", body: { email, name } });
    if (error) setFailed(true);
    else window.location.assign("/");
  }

  return (
    <section aria-labelledby="dev-sign-in" className="flex flex-col gap-2 border-t pt-4">
      <h2 id="dev-sign-in" className="text-xs font-medium text-muted-foreground">
        Development sign-in
      </h2>
      {devUsers.map((user) => (
        <Button key={user.email} variant="outline" onClick={() => signInAs(user.email, user.name)}>
          {user.name}, {user.role}
        </Button>
      ))}
      {failed && (
        <p role="alert" className="text-sm text-red-900">
          Sign-in failed. Run <code>pnpm seed</code> to create these users.
        </p>
      )}
    </section>
  );
}
