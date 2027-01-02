import { permanentRedirect } from "next/navigation";

export default function VocalRemoverRedirect() {
  permanentRedirect("/audio/vocal-remover");
}

