import { redirect } from "next/navigation";

/* The root is not a destination; the middleware decides whether /dashboard is
   reachable. */
export default function Home() {
  redirect("/dashboard");
}
