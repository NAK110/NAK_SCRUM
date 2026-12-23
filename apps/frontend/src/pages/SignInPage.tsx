import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { devUsers } from "@nak/shared";
import { Button } from "@/components/ui/button";
import { authClient, configQuery } from "@/lib/api";
import { signInErrorMessage } from "@/lib/refusal-messages";

export function SignInPage({ error }: { error: string | undefined }) {
  const { data: config } = useQuery(configQuery);
  const message = signInErrorMessage(error);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{config?.appName}</h1>
      {message && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {message}
        </p>
      )}
      <Button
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
      <h2 id="dev-sign-in" className="text-sm font-medium">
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
