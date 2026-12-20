async function getMessage() {
  const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
  try {
    const res = await fetch(`${base}/api/hello`, { cache: "no-store" });
    return (await res.json()).message;
  } catch {
    return "Backend not reachable";
  }
}

export default async function Home() {
  return <main><h1>{await getMessage()}</h1></main>;
}
