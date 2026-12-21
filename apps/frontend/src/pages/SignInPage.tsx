import { useQuery } from "@tanstack/react-query";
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
    </main>
  );
}
