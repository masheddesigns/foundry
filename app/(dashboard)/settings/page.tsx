"use client";

import { useState } from "react";
import { ProfileModal } from "@/components/profile-modal";

export default function SettingsPage() {
  return (
    <div className="py-6">
      <ProfileModal isOpen={true} onClose={() => (window.location.href = "/")} />
    </div>
  );
}
