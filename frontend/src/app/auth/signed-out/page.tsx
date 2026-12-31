import { SignedOut } from "@/components/signed-out";

export default async function SignedOutPage({ searchParams }: PageProps<"/auth/signed-out">) {
  const { error } = await searchParams;
  return <SignedOut failed={error === "sign-in-failed"} />;
}
