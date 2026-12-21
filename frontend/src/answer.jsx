import Markdown from 'markdown-to-jsx/react';

// The assistant's answers arrive as Markdown. HTML in them stays text, and a heading is only
// bold: a real one would take an id made from its words, which could collide with the page's own.
var bold = function ({ children }) { return <p><strong>{children}</strong></p>; };
var OPTIONS = {
  disableParsingRawHTML: true,
  forceBlock: true,
  overrides: {
    h1: bold, h2: bold, h3: bold, h4: bold, h5: bold, h6: bold,
    // A table is often wider than the panel, so it scrolls inside its own message.
    table: function ({ children }) { return <div className="r-chat-table"><table>{children}</table></div>; },
  },
};

export default function Answer({ text }) {
  return <div className="r-chat-md"><Markdown options={OPTIONS}>{text}</Markdown></div>;
}
