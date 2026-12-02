import { Suspense, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

export default function AdminLoginLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F4EDE3]">
          <div className="flex flex-col items-center gap-5 text-[#211A17]">
            <Loader2
              size={34}
              className="animate-spin text-[#B96B4B]"
            />

            <h1 className="font-serif text-3xl">
              Savoria
              <span className="text-[#B96B4B]">.</span>
            </h1>

            <p className="text-sm text-[#80756D]">
              Loading secure login...
            </p>
          </div>
        </main>
      }
    >
      {children}
    </Suspense>
  );
}