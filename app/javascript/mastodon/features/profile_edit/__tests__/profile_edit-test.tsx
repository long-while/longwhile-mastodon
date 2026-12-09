import { createRef } from 'react';

import { fireEvent, render, screen, waitFor } from 'mastodon/test_helpers';

import { ProfileEditModal } from '../index';
import type { ProfileEditModalRef } from '../index';
import type { CredentialAccountJSON } from '../types';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
  dispatch: vi.fn(),
  importFetchedAccount: vi.fn((account: unknown) => ({
    type: 'ACCOUNT_IMPORT',
    account,
  })),
}));

vi.mock('mastodon/api', () => ({
  default: () => ({
    get: mocks.get,
    patch: mocks.patch,
    delete: mocks.del,
  }),
}));

vi.mock('mastodon/store', () => ({
  useAppDispatch: () => mocks.dispatch,
}));

vi.mock('mastodon/actions/importer', () => ({
  importFetchedAccount: mocks.importFetchedAccount,
}));

const account = (overrides: Partial<CredentialAccountJSON> = {}) =>
  ({
    id: '1',
    display_name: '한참',
    avatar: 'https://example.test/avatars/original/missing.png',
    header: 'https://example.test/headers/original/missing.png',
    note: '<p>소개 HTML</p>',
    fields: [],
    source: {
      note: '원문 소개\n둘째 줄',
      fields: [{ name: '블로그', value: 'https://example.test' }],
    },
    ...overrides,
  }) as unknown as CredentialAccountJSON;

const serverError = (status: number, data: unknown) =>
  Object.assign(new Error('request failed'), {
    isAxiosError: true,
    response: { status, data },
  });

const renderModal = async (loaded = account()) => {
  mocks.get.mockResolvedValue({ data: loaded });

  const onClose = vi.fn();
  const view = render(<ProfileEditModal onClose={onClose} />);

  await screen.findByLabelText('Name');

  return { onClose, ...view };
};

const saveButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: /^Sav/ });

const formDataOf = (callIndex = 0) =>
  mocks.patch.mock.calls[callIndex]?.[1] as FormData;

const fileInput = (container: HTMLElement, name: 'avatar' | 'header') => {
  const input = container.querySelector<HTMLInputElement>(
    `input[name=${name}]`,
  );

  if (!input) throw new Error(`no ${name} file input`);
  return input;
};

const pick = (input: HTMLInputElement, file: File) => {
  fireEvent.change(input, { target: { files: [file] } });
};

const createObjectURL = vi.fn<(file: Blob) => string>();

describe('<ProfileEditModal />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createObjectURL.mockReturnValue('blob:preview');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
  });

  it('prefills the raw text from verify_credentials, not the HTML', async () => {
    await renderModal();

    expect(mocks.get).toHaveBeenCalledWith(
      '/api/v1/accounts/verify_credentials',
      expect.anything(),
    );
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('한참');
    expect(screen.getByLabelText<HTMLTextAreaElement>('Bio').value).toBe(
      '원문 소개\n둘째 줄',
    );
    expect(screen.getByLabelText<HTMLInputElement>('Label 1').value).toBe(
      '블로그',
    );
    expect(screen.getByLabelText<HTMLInputElement>('Content 1').value).toBe(
      'https://example.test',
    );
    expect(screen.getByLabelText<HTMLInputElement>('Label 2').value).toBe('');
    expect(screen.getByText('2/40')).toBeTruthy();
  });

  it('keeps Save disabled until something changes, and again when it is undone', async () => {
    await renderModal();

    expect(saveButton().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '새 이름' },
    });
    expect(saveButton().disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '한참' },
    });
    expect(saveButton().disabled).toBe(true);
  });

  it('sends multipart text and only the changed images, then updates the store and closes', async () => {
    const saved = account({ display_name: '새 이름' });

    mocks.patch.mockResolvedValue({ data: saved });

    const { onClose, container } = await renderModal();
    const avatar = new File(['a'], 'a.png', { type: 'image/png' });

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '새 이름' },
    });
    fireEvent.change(screen.getByLabelText('Label 2'), {
      target: { value: '링크' },
    });
    fireEvent.change(screen.getByLabelText('Content 2'), {
      target: { value: 'https://two.test' },
    });
    pick(fileInput(container, 'avatar'), avatar);
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    expect(mocks.patch).toHaveBeenCalledTimes(1);
    expect(mocks.patch.mock.calls[0]?.[0]).toBe(
      '/api/v1/accounts/update_credentials',
    );

    const form = formDataOf();

    expect(form).toBeInstanceOf(FormData);
    expect(form.get('display_name')).toBe('새 이름');
    expect(form.get('note')).toBe('원문 소개\n둘째 줄');
    expect(form.get('fields_attributes[0][name]')).toBe('블로그');
    expect(form.get('fields_attributes[1][name]')).toBe('링크');
    expect(form.get('fields_attributes[1][value]')).toBe('https://two.test');
    expect(form.get('fields_attributes[3][name]')).toBe('');
    expect((form.get('avatar') as File).name).toBe('a.png');
    expect(form.has('header')).toBe(false);

    expect(mocks.importFetchedAccount).toHaveBeenCalledWith(saved);
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'ACCOUNT_IMPORT',
      account: saved,
    });
    expect(mocks.del).not.toHaveBeenCalled();
  });

  it('shows a preview of a picked image straight away', async () => {
    const { container } = await renderModal();

    pick(
      fileInput(container, 'header'),
      new File(['h'], 'h.jpg', { type: 'image/jpeg' }),
    );

    await waitFor(() => {
      expect(
        container
          .querySelector('.profile-edit__image--header img')
          ?.getAttribute('src'),
      ).toBe('blob:preview');
    });
    expect(saveButton().disabled).toBe(false);
  });

  it('refuses a wrong type or an oversized image before uploading', async () => {
    const { container } = await renderModal();

    pick(
      fileInput(container, 'avatar'),
      new File(['x'], 'x.bmp', { type: 'image/bmp' }),
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/Only PNG, JPEG, GIF and WebP/)).toBeTruthy();

    const big = new File(['x'], 'big.png', { type: 'image/png' });

    Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 });
    pick(fileInput(container, 'header'), big);
    expect(await screen.findByText('Images can be up to 8MB.')).toBeTruthy();

    expect(saveButton().disabled).toBe(true);
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('removes an existing image with DELETE and no PATCH', async () => {
    const withAvatar = account({ avatar: 'https://example.test/a/abc.png' });

    mocks.del.mockResolvedValue({ data: account() });

    const { onClose } = await renderModal(withAvatar);

    expect(
      screen.queryByRole('button', { name: 'Remove header image' }),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove profile photo' }),
    );
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    expect(mocks.del).toHaveBeenCalledWith('/api/v1/profile/avatar');
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it('asks before closing with unsaved edits and hands back the draft', async () => {
    mocks.get.mockResolvedValue({ data: account() });
    const ref = createRef<ProfileEditModalRef>();
    render(<ProfileEditModal ref={ref} onClose={vi.fn()} />);
    await screen.findByLabelText('Name');

    expect(ref.current?.getCloseConfirmationMessage()).toBeNull();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '고친 이름' },
    });

    const confirmation = ref.current?.getCloseConfirmationMessage();

    expect(confirmation?.props.restoreDraft.text.displayName).toBe('고친 이름');
  });

  it('comes back with the draft after the close confirmation is cancelled', async () => {
    mocks.get.mockResolvedValue({ data: account() });
    const restoreDraft = {
      text: { displayName: '되살린 이름', note: '', fields: [] },
      avatar: { file: null, removed: false },
      header: { file: null, removed: false },
    };
    render(<ProfileEditModal onClose={vi.fn()} restoreDraft={restoreDraft} />);

    const name = await screen.findByLabelText<HTMLInputElement>('Name');

    expect(name.value).toBe('되살린 이름');
    expect(saveButton().disabled).toBe(false);
  });

  it('replaces an English server message with its own wording', async () => {
    mocks.patch.mockRejectedValue(
      serverError(422, {
        error: 'Validation failed',
        details: {
          display_name: [
            {
              error: 'ERR_TOO_LONG',
              description: 'is too long (maximum is 40 characters)',
            },
          ],
        },
      }),
    );

    await renderModal();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '바꿈' },
    });
    fireEvent.click(saveButton());

    expect(await screen.findByText('Name: is too long')).toBeTruthy();
  });

  it('shows the server validation message in the modal and stays open', async () => {
    mocks.patch.mockRejectedValue(
      serverError(422, {
        error: 'Validation failed',
        details: {
          display_name: [
            { error: 'ERR_TOO_LONG', description: '너무 깁니다 (최대 40자)' },
          ],
        },
      }),
    );

    const { onClose } = await renderModal();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '바꿈' },
    });
    fireEvent.click(saveButton());

    expect(
      await screen.findByText('Name: 너무 깁니다 (최대 40자)'),
    ).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(saveButton().disabled).toBe(false);
    expect(screen.getByLabelText<HTMLInputElement>('Name').disabled).toBe(
      false,
    );
  });

  it('reports a network failure', async () => {
    mocks.patch.mockRejectedValue(new Error('Network Error'));

    await renderModal();

    fireEvent.change(screen.getByLabelText('Bio'), {
      target: { value: '새 소개' },
    });
    fireEvent.click(saveButton());

    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
  });

  it('disables the inputs and shows progress while saving', async () => {
    let finish: (value: unknown) => void = () => undefined;

    mocks.patch.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    await renderModal();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '저장 중' },
    });
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('Name').disabled).toBe(
        true,
      );
    });
    expect(saveButton().getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeTruthy();

    finish({ data: account() });
  });

  it('offers a retry when the profile cannot be loaded', async () => {
    mocks.get.mockRejectedValueOnce(new Error('boom'));

    render(<ProfileEditModal onClose={vi.fn()} />);

    expect(
      await screen.findByText('Could not load your profile.'),
    ).toBeTruthy();

    mocks.get.mockResolvedValue({ data: account() });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByLabelText('Name')).toBeTruthy();
  });

  it('links to the server settings page for what the modal does not cover', async () => {
    await renderModal();

    expect(
      screen
        .getByRole('link', { name: 'Advanced settings' })
        .getAttribute('href'),
    ).toBe('/settings/profile');
  });

  it('asks before leaving through the advanced settings link with unsaved edits', async () => {
    const { onClose } = await renderModal();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: '고친 이름' },
    });
    fireEvent.click(screen.getByRole('link', { name: 'Advanced settings' }));

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});
