import endMentionMatch from 'twitter-text/dist/regexp/endMentionMatch';

import { urlRegex } from './url_regex';

const urlPlaceholder = '$2xxxxxxxxxxxxxxxxxxxxxxx';

const WORD = '\\p{L}\\p{M}\\p{Nd}\\p{Pc}';
const USERNAME = '[a-z0-9_]+(?:[.-]+[a-z0-9_]+)*';
const mentionRegex = new RegExp(
  `(?<![=/${WORD}])@(${USERNAME})(?:@([${WORD}]+(?:[.-]+[${WORD}]+)*))?`,
  'giu',
);

const MAX_DOMAIN_LENGTH = 253;

const shortenMention = (match, username, domain, offset, whole) => {
  const after = whole.slice(offset + match.length);

  if (endMentionMatch.test(after)) return match;
  if (domain && domain.length > MAX_DOMAIN_LENGTH) return match;

  return `@${username}`;
};

export function countableText(inputText) {
  return inputText
    .replace(urlRegex, urlPlaceholder)
    .replace(mentionRegex, shortenMention);
}
