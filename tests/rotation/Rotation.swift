import UIKit
import XCTest

@MainActor final class Rotation: XCTestCase {
    let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    var web: XCUIElement { safari.webViews.firstMatch }

    func control(_ label: String) -> XCUIElement {
        web.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    func require(_ element: XCUIElement) {
        XCTAssertTrue(element.waitForExistence(timeout: 8))
    }

    func capture(_ name: String, landscape: Bool) throws {
        let cancel = web.buttons["Cancel"].firstMatch
        let pass = control("Pass")
        require(cancel)
        require(pass)
        XCTAssertTrue(pass.isHittable, "Pass is obscured")
        XCTAssertTrue(cancel.isHittable, "Cancel is obscured")
        XCTAssertFalse(pass.frame.intersects(cancel.frame))
        let image = XCUIScreen.main.screenshot()
        let size = image.image.size
        XCTAssertEqual(size.width > size.height, landscape)
        print("Rotation \(name) Pass \(pass.frame), Cancel \(cancel.frame)")
        let path = FileManager.default.temporaryDirectory.appendingPathComponent(name + ".png")
        // XCUIScreenshot can return portrait pixels with an orientation
        // on UIImage alone. Write the displayed orientation into the PNG.
        let format = UIGraphicsImageRendererFormat()
        format.scale = image.image.scale
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        let data = renderer.pngData { _ in
            image.image.draw(in: CGRect(origin: .zero, size: size))
        }
        try data.write(to: path, options: .atomic)
    }

    func testPassReview() throws {
        continueAfterFailure = false
        let device = XCUIDevice.shared
        let initial = device.orientation
        defer { device.orientation = initial.isLandscape ? initial : .portrait }
        device.orientation = .portrait
        safari.activate()
        let start = web.buttons["Start as member A"].firstMatch
        require(start)
        start.tap()
        for name in ["View introduction", "Review my decision"] {
            let link = web.links[name].firstMatch
            require(link)
            link.tap()
        }
        let pass = control("Pass")
        require(pass)
        XCTAssertTrue(pass.isHittable)
        pass.tap()
        require(control("Pass on this introduction?"))
        try capture("portrait", landscape: false)
        device.orientation = .landscapeLeft
        require(control("Pass on this introduction?"))
        try capture("landscape", landscape: true)
        web.buttons["Cancel"].firstMatch.tap()
        XCTAssertTrue(web.buttons["Cancel"].firstMatch.waitForNonExistence(timeout: 5))
        require(web.buttons["I’d like to meet"].firstMatch)
        device.orientation = .portrait
        require(control("Pass"))
        XCTAssertTrue(pass.isHittable)
        XCTAssertFalse(control("Pass on this introduction?").exists)
    }
}
