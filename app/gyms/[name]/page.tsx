import { Suspense } from "react";
import type { Metadata } from "next";
import GymDaySwitcher from "@/app/components/GymDaySwitcher";
import GymFloorPlan from "@/app/components/GymFloorPlan";
import floorPlans from "@/lib/floor-plans.json";
import { revoSlug } from "@/lib/revo-location";
import GymContent from "@/app/components/GymContent";
import GymContentSkeleton from "@/app/components/GymContentSkeleton";
import { getDataFreshness, getGymMeta, resolveGymDate } from "@/lib/fetchData";
import StaleDataBanner from "@/app/components/StaleDataBanner";
import JsonLd from "@/app/components/JsonLd";

type PageProps = {
  params: Promise<{ name: string }>;
  searchParams?: Promise<{ date?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const gymName = decodeURIComponent((await params).name);

  try {
    const gym = await getGymMeta(gymName);
    if (!gym) {
      return { title: gymName };
    }

    const location = [gym.address, gym.state].filter(Boolean).join(", ");
    const title = `${gym.name} live member count`;
    const description = `How busy ${gym.name} is right now, plus today's count against its weekly average. ${location}.`;

    return {
      title,
      description,
      alternates: { canonical: `/gyms/${encodeURIComponent(gym.name)}` },
      openGraph: { title, description, url: `/gyms/${encodeURIComponent(gym.name)}` },
    };
  } catch {
    return { title: gymName };
  }
}

export default async function page({ params, searchParams }: PageProps) {
  const gymName = decodeURIComponent((await params).name);
  const selectedDate = (await searchParams)?.date;
  const [freshness, gymMeta] = await Promise.all([
    getDataFreshness(),
    getGymMeta(gymName),
  ]);

  const timezone = gymMeta?.timezone || "Australia/Perth";
  const date = resolveGymDate(timezone, selectedDate);
  const plans: Record<string, string> = floorPlans;
  const floorPlan = gymMeta && plans[revoSlug(gymMeta.name)];
  const gymUrl = `https://revotracker.dvcklab.com/gyms/${encodeURIComponent(gymName)}`;

  // PocketBase stores the whole address in one field ("37 Ellen Stirling Blvd,
  // Innaloo WA 6018"), so split it rather than repeating the postcode.
  const [streetPart, localityPart] = (gymMeta?.address ?? "").split(",").map((part) => part.trim());
  const localityMatch = localityPart?.match(/^(.*?)\s+([A-Za-z]{2,3})\s+(\d{4})$/);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-8">
      {gymMeta ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "HealthClub",
            name: `Revo Fitness ${gymMeta.name}`,
            url: gymUrl,
            address: {
              "@type": "PostalAddress",
              streetAddress: streetPart || gymMeta.address,
              ...(localityMatch
                ? {
                    addressLocality: localityMatch[1],
                    addressRegion: localityMatch[2],
                    postalCode: localityMatch[3],
                  }
                : {
                    addressRegion: gymMeta.state,
                    postalCode: String(gymMeta.postcode),
                  }),
              addressCountry: "AU",
            },
            ...(gymMeta.latitude != null && gymMeta.longitude != null
              ? {
                  geo: {
                    "@type": "GeoCoordinates",
                    latitude: gymMeta.latitude,
                    longitude: gymMeta.longitude,
                  },
                }
              : {}),
            additionalProperty: {
              "@type": "PropertyValue",
              name: "Squat racks",
              value: gymMeta.squatRacks,
            },
          }}
        />
      ) : null}

      <header className="flex flex-col justify-between gap-4 py-5 sm:py-7 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center justify-between gap-4 md:justify-start">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{gymName}</h1>
          {floorPlan && <GymFloorPlan key={floorPlan} gymName={gymName} src={floorPlan} />}
        </div>
        <GymDaySwitcher
          gymName={gymName}
          selectedDate={date.selectedDay.format("YYYY-MM-DD")}
          todayDate={date.today}
          timezone={timezone}
        />
      </header>

      <StaleDataBanner freshness={freshness} className="mx-auto mb-4 w-full max-w-2xl" />

      <Suspense fallback={<GymContentSkeleton />}>
        <GymContent gymName={gymName} date={date} stale={freshness.stale} />
      </Suspense>
    </div>
  );
}
