# Atom

**Hackable, once again.**

Atom is a hackable text editor for the 21st century, built on [Electron](https://github.com/electron/electron), and based on everything we love about our favorite editors. We designed it to be deeply customizable, but still approachable using the default configuration.

This fork is a community-maintained revival: modernized for current Electron/Linux, with dead links and sunset-era blockers removed, while keeping Atom’s original look and feel.

![Atom](https://user-images.githubusercontent.com/378023/49132477-f4b77680-f31f-11e8-8357-ac6491761c6c.png)

![Atom Screenshot](https://user-images.githubusercontent.com/378023/49132478-f4b77680-f31f-11e8-9e10-e8454d8d9b7e.png)

Visit [this fork](https://github.com/alex5ad/atom) or the [Pulsar project](https://github.com/pulsar-edit/pulsar) for related community work.

This project adheres to the Contributor Covenant [code of conduct](CODE_OF_CONDUCT.md).
By participating, you are expected to uphold this code.

## Documentation

See the [repository docs](docs/README.md), [build/run guide](BUILD_AND_RUN.md), and the [community Atom Flight Manual archive](https://flight-manual.atom-editor.cc/) for reference.

## Installing

### Prerequisites
- [Git](https://git-scm.com)

### macOS

Download/build from [this fork](https://github.com/alex5ad/atom) (see [BUILD_AND_RUN.md](BUILD_AND_RUN.md)).


### Windows

Use the source build instructions in [BUILD_AND_RUN.md](BUILD_AND_RUN.md) (packaged Windows builds are not yet published for this fork).


### Linux (verified)

```bash
git clone https://github.com/alex5ad/atom.git
cd atom
npm install --legacy-peer-deps --ignore-scripts
node node_modules/electron/install.js
./script/patch-native-modules.sh
./atom.sh
```

See [BUILD_AND_RUN.md](BUILD_AND_RUN.md) for details.

## Building

* [Linux](docs/build-instructions/linux.md)
* [macOS](docs/build-instructions/macOS.md)
* [Windows](docs/build-instructions/windows.md)

See also [BUILD_AND_RUN.md](BUILD_AND_RUN.md) for the current Electron 29 source-build flow.

## Discussion

* Discuss this fork on [GitHub Discussions](https://github.com/alex5ad/atom/discussions)
* Report bugs on [GitHub Issues](https://github.com/alex5ad/atom/issues)

## License

[MIT](LICENSE.md)

When using the Atom or other GitHub logos, be sure to follow the [GitHub logo guidelines](https://github.com/logos).
