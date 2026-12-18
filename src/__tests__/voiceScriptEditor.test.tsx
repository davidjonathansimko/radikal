import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import VoiceScriptEditor from '@/components/admin/VoiceScriptEditor';

const mockFetch = jest.fn();
const mockSaveReader = jest.fn().mockResolvedValue(undefined);
const mockDeepl = jest.fn();

jest.mock('@/lib/translationCache', () => ({
  fetchReaderTranslations: (...a: unknown[]) => mockFetch(...a),
  saveReaderTranslation: (...a: unknown[]) => mockSaveReader(...a),
}));
jest.mock('@/lib/adminTranslate', () => ({ deeplTranslate: (...a: unknown[]) => mockDeepl(...a) }));
jest.mock('@/lib/audioScripts', () => ({
  loadScripts: jest.fn().mockResolvedValue({ scripts: {}, missingTable: false }),
  saveScript: jest.fn().mockResolvedValue(null),
  deleteScript: jest.fn().mockResolvedValue(null),
}));

const SOURCE = 'Părinte, vino aici. Ștefan a venit.';

function setup(onChange = jest.fn()) {
  render(<VoiceScriptEditor slug="x" sourceText={SOURCE} onChange={onChange} />);
  fireEvent.click(screen.getByText(/Traducere și text pentru voce/));
  return onChange;
}

describe('VoiceScriptEditor: o singura traducere, folosita de cititori si de voce', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('daca traducerea exista deja, o arata si porneste textul pentru voce ca o copie, fara DeepL', async () => {
    mockFetch.mockResolvedValue({ de: { text: 'Vater, komm her. Stephen kam.', updatedAt: null } });
    const onChange = setup();
    fireEvent.click(screen.getByRole('button', { name: /Deutsch/ }));
    const reader = await screen.findByLabelText('Traducerea pentru cititori, Deutsch');
    expect((reader as HTMLTextAreaElement).value).toBe('Vater, komm her. Stephen kam.');
    const voice = await screen.findByLabelText('Text pentru voce, Deutsch');
    await waitFor(() => expect((voice as HTMLTextAreaElement).value).toBe('Vater, komm her. Stephen kam.'));
    expect(mockDeepl).not.toHaveBeenCalled();
    // O copie neatinsa nu e „textul tau": audio se genereaza ca pana acum.
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it('fara traducere, textul pentru voce asteapta, iar DeepL se cheama doar la cerere, cu textul original (aceeasi cheie ca la cititori)', async () => {
    mockFetch.mockResolvedValue({});
    mockDeepl.mockResolvedValue(['Vater, komm her.']);
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Deutsch/ }));
    expect(await screen.findByText(/Încă nu există traducere în Deutsch/)).toBeTruthy();
    expect(screen.queryByLabelText('Text pentru voce, Deutsch')).toBeNull();
    expect(mockDeepl).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Generează traducerea cu DeepL/ }));
    await waitFor(() => expect(mockDeepl).toHaveBeenCalledTimes(1));
    expect(mockDeepl).toHaveBeenCalledWith([SOURCE], 'de', 'ro');
    const voice = await screen.findByLabelText('Text pentru voce, Deutsch');
    await waitFor(() => expect((voice as HTMLTextAreaElement).value).toBe('Vater, komm her.'));
  });

  it('inlocuirea unui cuvant in traducere se aplica si in textul pentru voce, iar salvarea nu cheama DeepL', async () => {
    mockFetch.mockResolvedValue({ de: { text: 'Der Vater kommt.', updatedAt: null } });
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Deutsch/ }));
    await screen.findByLabelText('Traducerea pentru cititori, Deutsch');
    const voice = await screen.findByLabelText('Text pentru voce, Deutsch');
    await waitFor(() => expect((voice as HTMLTextAreaElement).value).toBe('Der Vater kommt.'));
    const [from] = screen.getAllByLabelText('Cuvântul din text');
    const [to] = screen.getAllByLabelText('Cum să apară în Deutsch');
    fireEvent.change(from, { target: { value: 'Vater' } });
    fireEvent.change(to, { target: { value: 'Papa' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Înlocuiește' })[0]);
    expect((screen.getByLabelText('Traducerea pentru cititori, Deutsch') as HTMLTextAreaElement).value).toBe('Der Papa kommt.');
    await waitFor(() => expect((screen.getByLabelText('Text pentru voce, Deutsch') as HTMLTextAreaElement).value).toBe('Der Papa kommt.'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvează traducerea' }));
    await waitFor(() => expect(mockSaveReader).toHaveBeenCalledWith(SOURCE, 'ro', 'de', 'Der Papa kommt.'));
    expect(mockDeepl).not.toHaveBeenCalled();
  });
});
