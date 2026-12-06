// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "GardenOSMac",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "GardenOSMac", targets: ["GardenOSMac"])
    ],
    targets: [
        .executableTarget(
            name: "GardenOSMac",
            path: "Sources/GardenOSMac"
        )
    ]
)
