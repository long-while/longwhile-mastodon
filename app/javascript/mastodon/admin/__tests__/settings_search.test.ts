import {
  isRowShown,
  matchRow,
  normalize,
  tokenize,
} from '../settings_search';

const profile = {
  name: '프로필',
  group: '',
  labels: ['이름', '자기소개', '팔로우를 직접 승인하기'],
  words: ['프로텍트', '잠금'],
};

describe('settings search', () => {
  it('ignores spacing and case', () => {
    expect(normalize(' PC 용 화면 ')).toBe('pc용화면');
    expect(tokenize('  팔로우  승인 ')).toEqual(['팔로우', '승인']);
  });

  it('keeps every row when the query is empty', () => {
    expect(matchRow(profile, [])).toEqual({ matches: true });
  });

  it('finds a setting by words that are apart in its label and shows that label', () => {
    expect(matchRow(profile, tokenize('팔로우 승인'))).toEqual({
      matches: true,
      label: '팔로우를 직접 승인하기',
    });
  });

  it('matches hidden words without showing them', () => {
    expect(matchRow(profile, tokenize('프로텍트'))).toEqual({
      matches: true,
      label: undefined,
    });
  });

  it('shows nothing extra when the row name itself matches', () => {
    expect(matchRow(profile, tokenize('프로필'))).toEqual({ matches: true });
  });

  it('drops a row when any word is missing', () => {
    expect(matchRow(profile, tokenize('팔로우 테마'))).toEqual({
      matches: false,
    });
  });

  it('matches the group name, so "계정" keeps the account rows', () => {
    expect(
      matchRow(
        { name: '로그인 기기와 기록', group: '계정', labels: [], words: [] },
        tokenize('계정'),
      ).matches,
    ).toBe(true);
  });

  it('keeps child rows folded until something is typed', () => {
    const empty = matchRow(profile, []);
    expect(isRowShown(false, [], empty)).toBe(true);
    expect(isRowShown(true, [], empty)).toBe(false);
  });

  it('lets a matching child row out while searching and hides a missing parent', () => {
    const tokens = tokenize('비밀번호');
    const child = matchRow(
      { name: '계정 설정', group: '', labels: [], words: ['계정', '비밀번호'] },
      tokens,
    );
    expect(isRowShown(true, tokens, child)).toBe(true);
    expect(isRowShown(false, tokens, matchRow(profile, tokens))).toBe(false);
  });
});
