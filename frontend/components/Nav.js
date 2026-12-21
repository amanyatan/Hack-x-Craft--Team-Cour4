"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

const APP = [["/dashboard", "Dashboard"], ["/assistant", "Assistant"], ["/estimate", "Cost"], ["/hospitals", "Hospitals"], ["/compare", "Compare"], ["/plans", "Plans"], ["/reports", "Reports"], ["/verify", "Verify"], ["/emergency", "Emergency"]];

export default function Nav() {
  const { user, logout } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const links = user ? [...APP, ...(user.role === "admin" ? [["/admin", "Admin"]] : [])] : [["/product", "Product"], ["/features", "Features"]];
  return (
    <header className="nav">
      <Link href={user ? "/dashboard" : "/"} className="logo"><img src="/logo.svg" alt="" width={28} height={28} style={{ verticalAlign: "-7px", marginRight: 8, borderRadius: 8 }} />NuroCare</Link>
      <nav>
        {links.map(([h, l]) => <Link key={h} href={h} className={path.startsWith(h) ? "on" : ""}>{l}</Link>)}
      </nav>
      <div className="navr">
        {user ? (<>
          <Link href="/profile" className="btn ghost">{user.name.split(" ")[0]}</Link>
          <button className="btn ghost" onClick={() => { logout(); router.push("/"); }}>Log out</button>
        </>) : (<>
          <Link href="/login" className="btn ghost">Log in</Link>
          <Link href="/signup" className="btn">Get started</Link>
        </>)}
      </div>
    </header>
  );
}
