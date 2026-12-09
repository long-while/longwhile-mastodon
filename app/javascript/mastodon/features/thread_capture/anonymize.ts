export const aliasLabel = (index: number): string => {
  let n = index;
  let label = '';

  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);

  return label;
};

export class AliasTable {
  private labels = new Map<string, string>();
  private people = 0;

  labelFor(key: string): string {
    const known = this.labels.get(key);

    if (known) {
      return known;
    }

    const label = aliasLabel(this.people);
    this.people += 1;
    this.labels.set(key, label);
    return label;
  }

  link(key: string, existingKey: string): void {
    const label = this.labels.get(existingKey);

    if (label && !this.labels.has(key)) {
      this.labels.set(key, label);
    }
  }
}

interface AliasSource {
  account: { id: string; url: string };
  mentions: readonly { id: string; url: string }[];
}

export const buildAliasTable = (posts: readonly AliasSource[]): AliasTable => {
  const table = new AliasTable();

  posts.forEach(({ account }) => {
    table.labelFor(account.id);
    table.link(account.url, account.id);
  });

  posts.forEach(({ mentions }) => {
    mentions.forEach((mention) => {
      table.labelFor(mention.id);
      table.link(mention.url, mention.id);
    });
  });

  return table;
};
