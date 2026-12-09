import { graphemeLength } from '../util/grapheme_length';

export const CharacterCounter: React.FC<{
  text: string;
  max: number;
  measure?: (text: string) => number;
}> = ({ text, max, measure = graphemeLength }) => {
  const diff = max - measure(text);

  if (diff < 0) {
    return (
      <span className='character-counter character-counter--over'>{diff}</span>
    );
  }

  return <span className='character-counter'>{diff}</span>;
};
