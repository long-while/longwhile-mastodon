import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { ModalButton, ModalFooter, ModalShell } from '../modal_shell';

const classesOf = (element: Element | null | undefined) =>
  Array.from(element?.classList ?? []);

describe('<ModalShell />', () => {
  it('is a labelled dialog with the close button at the end of the header', () => {
    const onClose = vi.fn();

    render(
      <ModalShell title='Add note' onClose={onClose}>
        <p>body</p>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Add note' });
    expect(classesOf(dialog)).toEqual(
      expect.arrayContaining([
        'modal-root__modal',
        'lw-modal',
        'lw-modal--task',
      ]),
    );

    const header = dialog.querySelector('.lw-modal__header');
    const close = screen.getByRole('button', { name: 'Close' });
    expect(header?.lastElementChild).toBe(close);

    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draws no close button without onClose', () => {
    render(<ModalShell title='Title' />);

    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('ties a label title to its field', () => {
    render(
      <ModalShell title='Note' titleFor='note-field'>
        <textarea id='note-field' />
      </ModalShell>,
    );

    expect(screen.getByLabelText('Note', { selector: 'textarea' }).id).toBe(
      'note-field',
    );
  });

  it('renders the footer after the body with the aside first', () => {
    render(
      <ModalShell
        title='Title'
        flush
        footer={
          <ModalFooter
            aside={<ModalButton variant='danger-text'>Delete</ModalButton>}
          >
            <ModalButton type='submit'>Save</ModalButton>
          </ModalFooter>
        }
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(classesOf(dialog.querySelector('.lw-modal__body'))).toContain(
      'lw-modal__body--flush',
    );
    expect(classesOf(dialog.lastElementChild)).toContain('lw-modal__footer');

    const save = screen.getByRole('button', { name: 'Save' });
    expect(save.getAttribute('type')).toBe('submit');
    expect(classesOf(save)).toContain('lw-modal__button--primary');
    expect(classesOf(screen.getByRole('button', { name: 'Delete' }))).toContain(
      'lw-modal__button--danger-text',
    );
  });
});

describe('<ModalButton />', () => {
  it('is a plain button by default so it never submits a form by accident', () => {
    render(<ModalButton>Next</ModalButton>);

    expect(
      screen.getByRole('button', { name: 'Next' }).getAttribute('type'),
    ).toBe('button');
  });
});
