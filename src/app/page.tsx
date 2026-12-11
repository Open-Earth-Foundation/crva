import { redirect } from "next/navigation";
import { connection } from "next/server";

import { NoCity } from "@/components/no-city";
import { devCityId } from "@/lib/config";

export default async function Home() {
  // Read the city at request time, not from the Docker build's environment.
  await connection();
  const city = devCityId();
  if (city) redirect(`/cities/${encodeURIComponent(city)}/crva`);
  return <NoCity />;
}
