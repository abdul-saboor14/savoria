import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  UserRound,
  ShieldCheck,
  UtensilsCrossed,
  ShoppingBag,
  ArrowRight,
  Sparkles,
} from "lucide-react";

import { auth } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

export default async function CustomerDashboard() {
  // Check the customer's Better Auth session.
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  // Redirect visitors who are not logged in.
  if (!session) {
    redirect("/login");
  }

  // Only customers can access this dashboard.
  const role = session.user.role ?? "user";

  if (role !== "user") {
    redirect("/403");
  }

  const customer = session.user;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#F4EDE3",
        color: "#211A17",
      }}
    >
      {/* HEADER */}
      <header
        style={{
          background: "#211A17",
          padding: "22px clamp(20px, 6vw, 90px)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 20,
          flexWrap: "wrap",
        }}
      >
        <Link
          href="/"
          style={{
            fontFamily: "Georgia, serif",
            fontSize: 32,
            fontWeight: 700,
            color: "#FFFFFF",
            textDecoration: "none",
          }}
        >
          Savoria
          <span style={{ color: "#B96B4B" }}>.</span>
        </Link>

        {/* HEADER ACTIONS */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 20,
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/"
            style={{
              color: "#E6D5C9",
              textDecoration: "none",
              fontSize: 13,
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            Back to Restaurant
            <ArrowRight size={15} />
          </Link>

          {/* WORKING LOGOUT BUTTON */}
          <LogoutButton />
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main
        style={{
          maxWidth: 1120,
          margin: "0 auto",
          padding: "75px 22px 110px",
        }}
      >
        {/* WELCOME SECTION */}
        <section style={{ marginBottom: 45 }}>
          <p
            style={{
              color: "#B96B4B",
              letterSpacing: 3,
              fontSize: 11,
              fontWeight: 700,
              marginBottom: 18,
            }}
          >
            SAVORIA CUSTOMER PORTAL
          </p>

          <h1
            style={{
              fontFamily: "Georgia, serif",
              fontSize: "clamp(39px, 6vw, 64px)",
              fontWeight: 400,
              marginBottom: 17,
            }}
          >
            Welcome back,
            <br />
            <em style={{ color: "#B96B4B" }}>
              {customer.name}.
            </em>
          </h1>

          <p
            style={{
              color: "#80756D",
              lineHeight: 1.9,
              maxWidth: 580,
            }}
          >
            Your dining experience begins here. Discover
            Savoria, manage your account, and enjoy
            everything we're preparing for you.
          </p>
        </section>

        {/* ACCOUNT INFORMATION */}
        <section
          style={{
            background: "#FFFCF7",
            border: "1px solid #E5DACE",
            borderRadius: 15,
            padding: "clamp(24px, 5vw, 38px)",
            marginBottom: 30,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 13,
              marginBottom: 28,
            }}
          >
            <UserRound size={25} color="#B96B4B" />

            <h2
              style={{
                fontFamily: "Georgia, serif",
                fontSize: 28,
              }}
            >
              My Account
            </h2>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 25,
            }}
          >
            <div>
              <p style={fieldLabel}>FULL NAME</p>
              <p style={fieldValue}>{customer.name}</p>
            </div>

            <div>
              <p style={fieldLabel}>EMAIL ADDRESS</p>
              <p style={fieldValue}>{customer.email}</p>
            </div>

            <div>
              <p style={fieldLabel}>ACCOUNT TYPE</p>
              <p style={fieldValue}>Customer</p>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 32,
              paddingTop: 20,
              borderTop: "1px solid #E5DACE",
              color: "#54775B",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            <ShieldCheck size={19} />
            Protected by Better Auth
          </div>
        </section>

        {/* RESTAURANT EXPERIENCE */}
        <section
          style={{
            background: "#211A17",
            borderRadius: 15,
            padding: "clamp(28px, 6vw, 48px)",
            color: "#F4EDE3",
            marginBottom: 30,
          }}
        >
          <Sparkles
            size={28}
            color="#D99B74"
            style={{ marginBottom: 20 }}
          />

          <h2
            style={{
              fontFamily: "Georgia, serif",
              fontSize: "clamp(29px, 4vw, 42px)",
              fontWeight: 400,
              marginBottom: 15,
            }}
          >
            Beautiful moments begin here.
          </h2>

          <p
            style={{
              color: "#C7B7AB",
              lineHeight: 1.9,
              maxWidth: 650,
              marginBottom: 30,
            }}
          >
            We're building your personal dining space,
            including menu browsing, food ordering,
            and reservation management.
          </p>

          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: "15px 22px",
              background: "#B96B4B",
              color: "#FFFFFF",
              fontSize: 13,
              fontWeight: 700,
              textDecoration: "none",
              borderRadius: 5,
            }}
          >
            Explore Savoria
            <ArrowRight size={17} />
          </Link>
        </section>

        {/* UPCOMING FEATURES */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 20,
          }}
        >
          <FeatureCard
            icon={<UtensilsCrossed size={25} />}
            title="Restaurant Menu"
            description="Explore our dishes and discover your favourites."
          />

          <FeatureCard
            icon={<ShoppingBag size={25} />}
            title="Food Ordering"
            description="Place and track your orders after the ordering system is connected."
          />
        </div>
      </main>

      {/* FOOTER */}
      <footer
        style={{
          background: "#211A17",
          color: "#C7B7AB",
          padding: "25px 20px",
          textAlign: "center",
          fontSize: 12,
        }}
      >
        © {new Date().getFullYear()} Savoria.
        All rights reserved.
      </footer>
    </div>
  );
}

const fieldLabel: React.CSSProperties = {
  color: "#B96B4B",
  fontSize: 11,
  letterSpacing: 1.5,
  fontWeight: 700,
  marginBottom: 10,
};

const fieldValue: React.CSSProperties = {
  color: "#211A17",
  fontSize: 17,
  fontWeight: 600,
  overflowWrap: "anywhere",
};

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div
      style={{
        background: "#FFFCF7",
        border: "1px solid #E5DACE",
        padding: 30,
        borderRadius: 14,
      }}
    >
      <div
        style={{
          color: "#B96B4B",
          marginBottom: 20,
        }}
      >
        {icon}
      </div>

      <h3
        style={{
          fontFamily: "Georgia, serif",
          fontSize: 24,
          marginBottom: 13,
        }}
      >
        {title}
      </h3>

      <p
        style={{
          fontSize: 14,
          color: "#80756D",
          lineHeight: 1.8,
        }}
      >
        {description}
      </p>

      <p
        style={{
          color: "#B96B4B",
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 1,
          marginTop: 20,
        }}
      >
        COMING NEXT
      </p>
    </div>
  );
}