"use client";
import { use } from "react";
import { TripPage } from "@/features/trip/TripPage";

export default function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <TripPage key={id} id={id} />;
}
