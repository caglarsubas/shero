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

    func captureReview(_ name: String, landscape: Bool) throws {
        let cancel = web.buttons["Cancel"].firstMatch
        let pass = control("Pass")
        require(cancel)
        require(pass)
        XCTAssertTrue(pass.isHittable, "Pass is obscured")
        XCTAssertTrue(cancel.isHittable, "Cancel is obscured")
        XCTAssertFalse(pass.frame.intersects(cancel.frame))
        print("Rotation \(name) Pass \(pass.frame), Cancel \(cancel.frame)")
        try capture(name, landscape: landscape)
    }

    func capture(_ name: String, landscape: Bool = false) throws {
        XCTAssertEqual(safari.state, .runningForeground)
        let image = XCUIScreen.main.screenshot()
        let size = image.image.size
        XCTAssertEqual(size.width > size.height, landscape)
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
        try captureReview("portrait", landscape: false)
        device.orientation = .landscapeLeft
        require(control("Pass on this introduction?"))
        try captureReview("landscape", landscape: true)
        web.buttons["Cancel"].firstMatch.tap()
        XCTAssertTrue(web.buttons["Cancel"].firstMatch.waitForNonExistence(timeout: 5))
        require(web.buttons["I’d like to meet"].firstMatch)
        device.orientation = .portrait
        require(control("Pass"))
        XCTAssertTrue(pass.isHittable)
        XCTAssertFalse(control("Pass on this introduction?").exists)
    }

    func text(_ part: String) -> XCUIElement {
        // Safari may expose the CSS-uppercase draft notice in display case.
        web.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] %@", part)).firstMatch
    }

    func testDraftRecovery() throws {
        continueAfterFailure = false
        let device = XCUIDevice.shared
        let initial = device.orientation
        defer { device.orientation = initial.isLandscape ? initial : .portrait }
        device.orientation = .portrait
        safari.activate()
        let start = web.buttons["Start as member A"].firstMatch
        require(start)
        start.tap()
        let interview = web.links["Resume interview"].firstMatch
        require(interview)
        interview.tap()

        let draft = "I can meet on Wednesdays."
        let answer = web.textViews.firstMatch
        let saved = text("I run on Saturdays. On Sundays I work. I can travel 20 minutes.")
        let question = text("You mentioned running")
        let finish = web.buttons["Finish"].firstMatch
        let send = web.buttons["Send answer"].firstMatch
        let discard = web.buttons["Discard draft"].firstMatch
        let resume = web.buttons["Resume"].firstMatch
        func checkDraft() {
            require(discard)
            require(answer)
            require(saved)
            require(question)
            require(finish)
            XCTAssertEqual(answer.value as? String, draft)
            XCTAssertTrue(send.isEnabled)
            XCTAssertFalse(finish.isEnabled)
        }
        func resumeDraft(afterBackground: Bool) throws {
            require(resume)
            require(text("Take your time."))
            require(text("Your place is saved."))
            require(text("Draft on this page"))
            XCTAssertFalse(saved.exists)
            XCTAssertFalse(answer.exists)
            XCTAssertFalse(text(draft).exists)
            if afterBackground {
                XCTAssertFalse(question.exists)
            } else {
                require(question)
            }
            try capture(afterBackground ? "background-return" : "paused")
            resume.tap()
            checkDraft()
        }

        require(answer)
        require(saved)
        require(send)
        XCTAssertFalse(send.isEnabled)
        // Safari may expose the placeholder as the empty field's value.
        let empty = answer.value as? String
        answer.tap()
        answer.typeText(draft)
        checkDraft()
        try capture("draft")
        saved.tap()
        XCTAssertTrue(safari.keyboards.firstMatch.waitForNonExistence(timeout: 5))
        device.orientation = .landscapeLeft
        checkDraft()
        try capture("draft-landscape", landscape: true)
        device.orientation = .portrait
        checkDraft()

        device.press(.home)
        XCTAssertTrue(safari.wait(for: .runningBackground, timeout: 5)
            || safari.state == .runningBackgroundSuspended)
        safari.activate()
        try resumeDraft(afterBackground: true)
        web.buttons["Pause"].firstMatch.tap()
        try resumeDraft(afterBackground: false)
        try capture("resumed")

        // This reload deliberately leaves the live page. If the browser
        // paused it on page hide, resume without recovering the old draft.
        if safari.keyboards.firstMatch.exists { saved.tap() }
        let reload = safari.buttons["ReloadButton"].firstMatch
        require(reload)
        reload.tap()
        XCTAssertTrue(discard.waitForNonExistence(timeout: 8))
        require(web.staticTexts.matching(NSPredicate(
            format: "label CONTAINS 'Take your time.' OR label CONTAINS 'You mentioned running'"
        )).firstMatch)
        if resume.exists {
            XCTAssertFalse(text("Draft on this page").exists)
            resume.tap()
        }
        require(question)
        require(saved)
        require(answer)
        require(finish)
        require(send)
        XCTAssertEqual(answer.value as? String, empty)
        XCTAssertFalse(discard.exists)
        XCTAssertFalse(send.isEnabled)
        XCTAssertTrue(finish.isEnabled)
        try capture("reloaded")
    }
}
