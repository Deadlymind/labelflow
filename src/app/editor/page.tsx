import { Editor } from "@/editor/editor";
import { firstLook } from "@/editor/first-look";
import { pageMetadata } from "@/site/product";

export const metadata = pageMetadata("/editor/", "Editor");
export default function Page() {
  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: our own lines, nothing from outside goes in */}
      <script dangerouslySetInnerHTML={{ __html: firstLook }} />
      <Editor />
    </>
  );
}
