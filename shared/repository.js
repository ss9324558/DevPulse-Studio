export function isRepositoryPath(path) {
  return (
    typeof path === 'string' &&
    path.length > 0 &&
    path.length <= 500 &&
    !/[\\\x00-\x1f\x7f\ud800-\udfff]/u.test(path) &&
    path.split('/').every((segment) => segment && segment !== '.' && segment !== '..')
  )
}
