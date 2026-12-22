import { Faq } from "@/site/faq";
import { pageMetadata } from "@/site/product";
import { answerOf, questions } from "@/site/questions";

export const metadata = pageMetadata("/faq/", "FAQ", "Files, sheets, rolls, barcodes and printers: answers to what people ask before they print labels with LabelFlow.");
export default function Page() {
  return (
    <>
      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: questions.map((question) => ({ "@type": "Question", name: question.ask, acceptedAnswer: { "@type": "Answer", text: answerOf(question) } })),
        })}
      </script>
      <Faq />
    </>
  );
}
