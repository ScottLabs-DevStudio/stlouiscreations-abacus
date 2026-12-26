import { Calculator } from "@/components/Calculator";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function Home() {
  return (
    <div className="pb-24 lg:pb-0 print:pb-0">
      <SiteHeader />
      <main>
        <Calculator />
      </main>
      <SiteFooter />
    </div>
  );
}
