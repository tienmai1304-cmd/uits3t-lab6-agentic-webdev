// Intentionally broken fixture for Sprint 3 defect detection. Not part of the app build.
const storage = { secretAccessKey: 'r2-plantedSecretValue-0123456789' };

export function LegacyPost() {
  return (
    <div className="post__option" onClick={() => console.log(storage)}>
      <p>Like</p>
    </div>
  );
}
