"use client";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { answerOf, questions } from "./questions";
import { Stickers } from "./stickers";
import "./pages.css";
import "./faq.css";

/** Questions on a strip of tickets, all of them open: nobody has to click to find an answer. */
export function Faq() {
  useLocale();
  return (
    <div className="page faq">
      <div className="faq-side">
        <Stickers text="FAQ" className="small" />
        <p>Ten things people ask before they print.</p>
        <p className="page-links">
          <a className="btn" href="/editor/">
            Open the editor
          </a>
          <a className="link" href="/guide/">
            How it works
          </a>
        </p>
      </div>
      <div className="tickets">
        {questions.map((question) => (
          <section key={question.ask}>
            <h2>{question.ask}</h2>
            <p translate="no">{answerOf(question)}</p>
            {question.more && (
              <a className="link" href={question.more.href}>
                {t(question.more.text)}
              </a>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
