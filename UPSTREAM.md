# Upstream versions

| Dependency | Version | Vendored path | Source |
| --- | --- | --- | --- |
| Kujo SSG | 1.0.0 (`0020115`) | `build.kujo`, search and validation scripts | <https://github.com/kujolang/ssg/releases/tag/v1.0.0> |
| SiteKit | 1.0.0 (`245c24d`) | `assets/sitekit/` | <https://github.com/kujolang/site-kit/releases/tag/v1.0.0> |

The SiteKit distribution is copied without modification.

The vendored SSG entrypoint changes the default action for custom-collection cards from `View Product` to `Read More`. It also exposes the normalized build paths to the template wrapper through `--template-plan`. The wrapper uses these paths to validate a staged site before replacing its generated output.

The build and documentation search index extract frontmatter and body lines with array slices. In a build of eight 1,000-line Unicode documents on Kujo 1.10.0, the median of three alternating runs fell from 293.59 ms to 247.78 ms for the site build and from 163.62 ms to 117.97 ms for the standalone search index. All generated files matched byte for byte, and the template contract passed.
