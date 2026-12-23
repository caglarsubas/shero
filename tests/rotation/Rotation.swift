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
        XCTAssertTrue(element.exists || element.waitForExistence(timeout: 8))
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

    // Long reviews can put a target outside Safari's accessibility viewport.
    // Scroll the web content, and only tap an accessible, hittable control.
    func show(_ element: XCUIElement, at fraction: CGFloat = 0.4) {
        let height = safari.frame.height
        var previous: CGFloat?
        for _ in 0..<12 {
            let visible = element.exists && !element.frame.isEmpty
            let delta = visible ? element.frame.midY / height - fraction : 0.52
            // Safari expands its bottom toolbar when scrolling back up.
            // Keep a reachable target after crossing it instead of chasing a
            // point that may have moved with the viewport.
            if visible && (abs(delta) < 0.12 || (previous ?? 0) * delta < 0)
                && element.isHittable { return }
            previous = delta
            let shift = min(max(delta, -0.52), 0.52)
            let from: CGFloat = shift < 0 ? 0.22 : 0.74
            let source = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.52, dy: from))
            let destination = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.52, dy: from - shift))
            source.press(forDuration: 0.05, thenDragTo: destination,
                         withVelocity: abs(delta) > 0.85 ? .fast : .slow,
                         thenHoldForDuration: 0.35)
        }
        XCTAssertTrue(element.exists && element.isHittable, "Cannot reach the requested control")
    }

    // Pool tests use Safari's actual local account selector. The runner
    // changes the synthetic pool between cases, keeping the signed-in
    // reviewer until the first member opens the offer.
    func beginPoolCase() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        safari.activate()
    }

    func signOut(_ name: String) {
        // Safari exposes the dialog launcher under the Other role.
        let account = control(name)
        require(account)
        account.tap()
        let signOut = web.buttons["Sign out"].firstMatch
        require(signOut)
        signOut.tap()
        require(web.buttons["Start as member A"].firstMatch)
    }

    func chooseLocalAccount(_ name: String, showFactor: Bool = false) throws {
        let more = control("Try another local account")
        require(more)
        if !more.isHittable { show(more) }
        more.tap()
        let picker = web.descendants(matching: .any).matching(NSPredicate(
            format: "value == %@ OR label == %@", "Member J · Waiting for a match", "Fictional session"
        )).firstMatch
        require(picker)
        if !picker.isHittable { show(picker) }
        picker.tap()
        let option = safari.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", name)).firstMatch
        if option.waitForExistence(timeout: 3) {
            option.tap()
        } else {
            let wheel = safari.pickerWheels.firstMatch
            require(wheel)
            wheel.adjust(toPickerWheelValue: name)
        }
        let done = safari.buttons["Done"].firstMatch
        if done.exists && done.isHittable { done.tap() }
        let open = web.buttons["Open session"].firstMatch
        require(open)
        if !open.isHittable { show(open) }
        open.tap()
        if name.hasPrefix("Staff ·") {
            let confirm = control("Confirm staff access")
            require(confirm)
            XCTAssertFalse(control("Open case").exists)
            if showFactor { try capture("factor") }
            confirm.tap()
        }
    }

    func tapVisible(_ element: XCUIElement) {
        require(element)
        if !element.isHittable { show(element) }
        XCTAssertTrue(element.isHittable)
        element.tap()
    }

    func openReport() {
        beginPoolCase()
        tapVisible(control("Start as member A"))
        let link = web.links["My report"].firstMatch
        require(link)
        show(link, at: 0.75)
        link.tap()
        require(control("Explore my report"))
    }

    func openExactReview() {
        beginPoolCase()
        tapVisible(control("Start as member A"))
        tapVisible(web.links["About me"].firstMatch)
        tapVisible(web.links["Review my details"].firstMatch)
        require(text("What I heard"))
    }

    func testReviewBefore() throws {
        openExactReview()
        require(text("You run on Saturdays"))
        try capture("before")
    }

    func openWording() {
        tapVisible(control("Preview exact wording"))
        require(text("Before you share"))
        require(text("I enjoy weekend runs"))
        checkReviewDeadline("If you approve, sharing ends")
        XCTAssertTrue(text("I enjoy weekend runs").isHittable)
        let cancel = web.buttons["Cancel"].firstMatch
        let allow = web.buttons["Allow this wording"].firstMatch
        for button in [cancel, allow] {
            require(button)
            XCTAssertTrue(button.isHittable)
            XCTAssertTrue(web.frame.contains(button.frame))
            XCTAssertGreaterThanOrEqual(button.frame.height, 52, "Measure CSS targets at Safari Page Zoom 100%")
            XCTAssertGreaterThanOrEqual(button.frame.width, 52)
        }
        print("Wording targets Cancel \(cancel.frame), Allow \(allow.frame)")
        let horizontalGap = max(cancel.frame.minX - allow.frame.maxX, allow.frame.minX - cancel.frame.maxX)
        let verticalGap = max(cancel.frame.minY - allow.frame.maxY, allow.frame.minY - cancel.frame.maxY)
        XCTAssertGreaterThanOrEqual(max(horizontalGap, verticalGap), 12)
    }

    func checkReviewDeadline(_ prefix: String) {
        let deadline = text(prefix)
        require(deadline)
        // Safari may separate the clock and AM with a narrow no-break space.
        let label = deadline.label.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        XCTAssertTrue(label.contains("\(prefix) May 9, 2027 at 11:00 AM DC"), label)
    }

    func showWithToolbar(_ action: XCUIElement) {
        // A short reverse drag exposes Safari's floating controls again.
        // isHittable alone can pass for a button partly covered by them.
        show(action, at: 0.42)
        let start = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.52, dy: 0.26))
        let end = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.52, dy: 0.42))
        start.press(forDuration: 0.05, thenDragTo: end, withVelocity: .slow,
                    thenHoldForDuration: 0.35)
        let bottom = safari.buttons.matching(NSPredicate(
            format: "label IN %@", ["Back", "Forward", "More", "Show Tabs", "Tabs", "Page Menu"]
        )).allElementsBoundByIndex.map(\.frame).filter {
            !$0.isEmpty && $0.midY > safari.frame.height * 0.8 && safari.frame.intersects($0)
        }
        XCTAssertFalse(bottom.isEmpty, "Expected Safari's expanded bottom controls")
        let edge = bottom.map(\.minY).min() ?? safari.frame.maxY
        print("Review \(action.label) \(action.frame), Safari controls start at \(edge)")
        XCTAssertTrue(action.isHittable)
        XCTAssertTrue(web.frame.contains(action.frame))
        XCTAssertLessThanOrEqual(action.frame.maxY + 12, edge)
    }

    func testReviewCancel() throws {
        openExactReview()
        require(control("Preview exact wording"))
        try capture("after")
        openWording()
        try capture("preview")
        tapVisible(web.buttons["Cancel"].firstMatch)
        require(control("Preview exact wording"))
        try capture("cancel")
    }

    func testReviewApprove() throws {
        beginPoolCase()
        require(text("What I heard"))
        openWording()
        tapVisible(web.buttons["Allow this wording"].firstMatch)
        require(text("Wording approved. Matching is still off."))
        // Keep the untouched focus position and the same top view as Android.
        let portrait = control("View portrait")
        require(portrait)
        XCTAssertTrue(portrait.isHittable)
        XCTAssertTrue(text("Wording approved. Matching is still off.").isHittable)
        XCTAssertTrue(text("What I heard").isHittable)
        checkReviewDeadline("Sharing ends")
        try capture("approved-focus")
        let origin = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.52, dy: 0.32))
        let top = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.52, dy: 0.70))
        origin.press(forDuration: 0.05, thenDragTo: top, withVelocity: .slow,
                     thenHoldForDuration: 0.35)
        require(portrait)
        XCTAssertTrue(portrait.isHittable)
        XCTAssertTrue(web.frame.contains(portrait.frame))
        XCTAssertTrue(text("Wording approved. Matching is still off.").isHittable)
        try capture("approved")
        tapVisible(portrait)
        require(text("What someone could see"))
        require(text("I enjoy weekend runs"))
        XCTAssertFalse(text("Saturday").exists)
        try capture("portrait")
        tapVisible(control("Back to my choices"))
        require(control("Stop sharing"))
        showWithToolbar(control("Stop sharing"))
        try capture("stop-clear")
    }

    func testReviewWithdraw() throws {
        beginPoolCase()
        let stop = control("Stop sharing")
        require(stop)
        showWithToolbar(stop)
        stop.tap()
        require(text("Sharing stopped. Matching is still off."))
        XCTAssertTrue(control("View portrait").isHittable)
        try capture("withdrawn")
        tapVisible(control("Use for matching"))
        require(control("Save matching"))
        require(control("Make this a requirement"))
        require(text("Currently off"))
        require(text("Unsaved"))
        require(text("Save to use this as a preference."))
        XCTAssertFalse(text("Sharing stopped.").exists)
        XCTAssertTrue(control("Save matching").isHittable)
        try capture("matching-draft")
        let preview = control("Preview exact wording")
        showWithToolbar(preview)
        XCTAssertLessThan(control("Save matching").frame.maxY, preview.frame.minY)
        try capture("preview-clear")
        openWording()
        require(text("Matching stays off."))
        tapVisible(web.buttons["Cancel"].firstMatch)
        require(preview)
        XCTAssertTrue(preview.isHittable)
        require(text("Save to use this as a preference."))
        XCTAssertFalse(text("Sharing stopped.").exists)
    }

    func testHideCard() throws {
        beginPoolCase()
        tapVisible(control("Start as member A"))
        tapVisible(web.links["About me"].firstMatch)
        tapVisible(control("Privacy controls"))
        require(control("Change visibility"))
        try capture("controls")
        tapVisible(control("Change visibility"))
        require(control("Turn on incognito"))
        try capture("visibility")
        tapVisible(control("Turn on incognito"))
        require(control("Preview audience"))
        try capture("hidden")
    }

    func testAllowAudience() throws {
        beginPoolCase()
        tapVisible(control("Privacy controls"))
        tapVisible(control("Preview audience"))
        require(text("I enjoy weekend runs"))
        try capture("audience")
        let allow = control("Approve this audience")
        require(allow)
        show(allow, at: 0.66)
        allow.tap()
        require(control("Review approval"))
        try capture("approved")
    }

    func privacyMenu(_ label: String) {
        let target = web.buttons[label].firstMatch
        require(target)
        // The dialog re-centers when the live projection replaces its loader.
        // Wait for a stable frame before tapping the actual labeled control.
        var previous = target.frame
        for _ in 0..<8 {
            RunLoop.current.run(until: Date().addingTimeInterval(0.15))
            if previous == target.frame && target.isHittable { break }
            previous = target.frame
        }
        XCTAssertTrue(target.isHittable)
        target.coordinate(withNormalizedOffset: CGVector(dx: 0.32, dy: 0.5)).tap()
    }

    func testAskPrivacy() throws {
        beginPoolCase()
        tapVisible(control("Privacy controls"))
        require(text("Your card stays hidden"))
        privacyMenu("Disclosure history")
        require(text("One member"))
        try capture("history")
        let backToPrivacy = web.buttons["Back to privacy"].firstMatch
        require(backToPrivacy)
        show(backToPrivacy, at: 0.79)
        backToPrivacy.tap()
        privacyMenu("Privacy requests")
        let picker = web.descendants(matching: .any).matching(NSPredicate(
            format: "value == %@ OR label == %@", "Choose a request", "What do you need?"
        )).firstMatch
        tapVisible(picker)
        let choice = "Correct a profile detail"
        let option = safari.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", choice)).firstMatch
        if option.waitForExistence(timeout: 3) {
            option.tap()
        } else {
            let wheel = safari.pickerWheels.firstMatch
            require(wheel)
            wheel.adjust(toPickerWheelValue: choice)
        }
        let done = safari.buttons["Done"].firstMatch
        if done.exists && done.isHittable { done.tap() }
        XCTAssertTrue(control("Send request").isEnabled)
        try capture("correction")
        tapVisible(control("Send request"))
        require(text("Response due"))
        try capture("received")
        tapVisible(control("Back to privacy"))
        privacyMenu("Download my data")
        tapVisible(control("Verify as A"))
        require(control("Request my copy"))
        try capture("verify")
        tapVisible(control("Request my copy"))
        require(control("Check progress"))
        try capture("queued")
    }

    func testCollectCopy() throws {
        beginPoolCase()
        tapVisible(control("Privacy controls"))
        privacyMenu("Privacy requests")
        require(text("Response ready"))
        try capture("resolved")
        tapVisible(control("Back to privacy"))
        privacyMenu("Download my data")
        require(control("Download JSON"))
        XCTAssertFalse(control("Download JSON").isEnabled)
        try capture("ready")
        tapVisible(control("Verify as B"))
        tapVisible(control("Download JSON"))
        require(text("couldn’t verify"))
        try capture("denied")
        tapVisible(control("Verify as A"))
        tapVisible(control("Download JSON"))
        // Confirm service delivery in the shared harness. Keep no file
        // on this simulator if Safari prompts to retain the fixture.
        let question = safari.textViews.matching(NSPredicate(
            format: "label CONTAINS %@", "shero-my-data.json"
        )).firstMatch
        require(question)
        require(safari.buttons["Download"].firstMatch)
        try capture("prompt")
        tapVisible(safari.buttons["Close"].firstMatch)
        require(text("Download link used"))
    }

    func testRecoverAccount() throws {
        beginPoolCase()
        tapVisible(control("Recover account"))
        require(text("Recover your account"))
        require(control("Request recovery link"))
        try capture("request")
        tapVisible(control("Request recovery link"))
        require(text("Check your simulated inbox"))
        require(control("Request human review"))
        try capture("inbox")
        tapVisible(control("Open simulated link"))
        require(text("Sign in on this device?"))
        try capture("recover")
        tapVisible(control("Recover and sign in"))
        require(text("Active devices"))
        require(control("Change phone"))
        try capture("account")
    }

    func testRemoveDevice() throws {
        beginPoolCase()
        tapVisible(control("Sign-in and devices"))
        require(text("Active devices"))
        let revoke = control("Sign out device")
        require(revoke)
        if !revoke.isHittable { show(revoke, at: 0.62) }
        try capture("devices")
        revoke.tap()
        require(text("Sign out this device?"))
        try capture("signout")
        tapVisible(control("Confirm sign-out"))
        require(text("Device signed out"))
        try capture("revoked")
    }

    func testVerifyPhone() throws {
        beginPoolCase()
        tapVisible(control("Sign-in and devices"))
        tapVisible(control("Change phone"))
        require(text("Check your current phone"))
        try capture("current")
        tapVisible(control("Confirm current phone"))
        require(text("Verify your new phone"))
        try capture("replacement")
        tapVisible(control("Verify new phone"))
        require(text("Phone changed"))
        try capture("changed")
        tapVisible(control("Done"))
        let report = control("Report unfamiliar activity")
        require(report)
        if !report.isHittable { show(report, at: 0.65) }
        require(text("Sign-in history"))
        try capture("history")
        report.tap()
        tapVisible(control("Report sign-in"))
        let receipt = text("Report saved")
        require(receipt)
        if !receipt.isHittable { show(receipt, at: 0.6) }
        try capture("reported")
    }

    func testBatchSettings() throws {
        beginPoolCase()
        try chooseLocalAccount("Staff · support")
        let settings = control("Batch settings")
        require(settings)
        show(settings, at: 0.32)
        try capture("desk")
        settings.tap()
        let limit = web.descendants(matching: .any).matching(NSPredicate(
            format: "value == %@ OR label == %@", "5 pairs", "Pair limit"
        )).firstMatch
        tapVisible(limit)
        let three = safari.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", "3 pairs")).firstMatch
        if three.waitForExistence(timeout: 3) {
            three.tap()
        } else {
            let wheel = safari.pickerWheels.firstMatch
            require(wheel)
            wheel.adjust(toPickerWheelValue: "3 pairs")
        }
        let done = safari.buttons["Done"].firstMatch
        if done.exists && done.isHittable { done.tap() }
        let save = control("Save settings")
        require(save)
        XCTAssertTrue(save.isEnabled)
        try capture("settings")
        tapVisible(save)
        tapVisible(control("Change history"))
        require(text("Version 1"))
        require(text("3 pairs"))
        try capture("history")
        tapVisible(control("Done"))
        tapVisible(control("Responder shifts"))
        require(text("Shift ends"))
        try capture("shift")
        tapVisible(control("Save shift"))
        require(text("Shift saved"))
    }

    // A few pixels visible at the dialog edge can count as hittable.
    // Scroll by touch until the entire target clears Safari's lower toolbar.
    func revealDecision(_ control: XCUIElement) {
        require(control)
        show(control, at: 0.65)
        XCTAssertTrue(control.isHittable)
        XCTAssertGreaterThan(control.frame.minY, safari.frame.height * 0.10)
        XCTAssertLessThan(control.frame.maxY, safari.frame.height * 0.84)
    }

    func testFraudReview() throws {
        beginPoolCase()
        try chooseLocalAccount("Staff · safety")
        tapVisible(control("Open case"))
        require(text("Please send a gift card"))
        XCTAssertFalse(text("Private unselected detail").exists)
        try capture("evidence")
        tapVisible(control("Review evidence"))
        askOption("Supporting evidence", "Choose a message", "Message 1 · Other member")
        askOption("Reviewed finding", "Choose a reason", "Pressure to send money")
        askOption("Proportionate action", "Choose an action", "Contact restricted for 24 hours")
        tapVisible(control("Review decision"))
        let apply = control("Apply decision")
        revealDecision(apply)
        try capture("decision")
        apply.tap()
        require(text("Resolved"))
    }

    func testFraudAppeal() throws {
        beginPoolCase()
        try chooseLocalAccount("Member D · Invited")
        require(text("Contact paused"))
        XCTAssertFalse(text("gift card").exists)
        try capture("notice")
        tapVisible(control("Appeal decision"))
        askOption("Why ask for a review?", "Choose a reason", "Important context is missing")
        let submit = control("Submit appeal")
        revealDecision(submit)
        try capture("appeal")
        submit.tap()
        let received = text("Review due by")
        require(received)
        if !received.isHittable { show(received, at: 0.65) }
        try capture("received")
    }

    func testFraudReversal() throws {
        beginPoolCase()
        try chooseLocalAccount("Staff · backup")
        tapVisible(control("Open case"))
        tapVisible(control("Review appeal"))
        require(text("Important context is missing"))
        askOption("Review outcome", "Choose a reason", "Insufficient evidence")
        tapVisible(control("Review decision"))
        let reverse = control("Reverse finding")
        revealDecision(reverse)
        try capture("reconsider")
        reverse.tap()
        require(text("Resolved"))
    }

    func testFraudResult() throws {
        beginPoolCase()
        try chooseLocalAccount("Member D · Invited")
        tapVisible(control("View your safety decisions"))
        require(text("Restriction lifted"))
        require(text("Appeal reviewed"))
        XCTAssertFalse(text("gift card").exists)
        try capture("reinstated")
    }

    func testOfferHandoff() throws {
        beginPoolCase()
        try chooseLocalAccount("Staff · safety")
        tapVisible(control("Open case"))
        require(text("Impersonation"))
        let offer = control("Offer handoff")
        require(offer)
        if !offer.isHittable { show(offer, at: 0.66) }
        try capture("offer")
        offer.tap()
        require(text("Handoff offered"))
        require(control("Cancel handoff"))
        try capture("pending")
    }

    func testAcceptHandoff() throws {
        beginPoolCase()
        try chooseLocalAccount("Staff · backup")
        require(text("Pending handoff"))
        XCTAssertFalse(text("Impersonation").exists)
        XCTAssertFalse(control("Open case").exists)
        let accept = control("Accept handoff")
        require(accept)
        XCTAssertTrue(accept.isHittable)
        try capture("incoming")
        accept.tap()
        tapVisible(control("Open case"))
        require(text("Impersonation"))
        require(text("Respond by"))
        try capture("accepted")
    }

    func testTravelUnchanged() throws {
        beginPoolCase()
        tapVisible(control("Start as member A"))
        tapVisible(control("Ask Shero"))
        let input = web.textFields["Ask Shero"].firstMatch
        tapVisible(input)
        input.typeText("Who can see my commute?")
        tapVisible(control("Ask"))
        require(text("Your commute stays private"))
        tapVisible(web.links["Review my choices"].firstMatch)
        tapVisible(control("Correct my commute"))
        let field = web.textViews.firstMatch
        tapVisible(field)
        field.typeText("Change my commute.")
        tapVisible(control("Preview changes"))
        require(text("How long is your commute?"))
        try capture("retry")
        askOption("Voice correction", "Other voice examples", "Travel for dates")
        tapVisible(control("Play correction"))
        let consent = control("Allow simulated voice")
        require(consent)
        try capture("opt-in")
        tapVisible(consent)
        let ready = NSPredicate(format: "value == %@", "I can travel 30 minutes.")
        let clip = web.textViews.matching(ready).firstMatch
        require(clip)
        try capture("played")
        tapVisible(control("Preview changes"))
        tapVisible(control("Travel for dates"))
        require(text("Your date travel limit is already 30 minutes"))
        require(control("Edit"))
        XCTAssertFalse(control("Confirm selected changes").exists)
        try capture("unchanged")
        tapVisible(web.buttons["Cancel"].firstMatch)
        require(control("Correct my commute"))
    }

    func testVoiceInterview() throws {
        beginPoolCase()
        tapVisible(control("Start as member A"))
        tapVisible(web.links["Resume interview"].firstMatch)
        let field = web.textViews.firstMatch
        require(field)
        let denied = text("Microphone access was denied")
        require(denied)
        if !denied.isHittable { show(denied) }
        try capture("denied")
        tapVisible(control("Talk"))
        let allow = control("Allow simulated voice")
        require(allow)
        try capture("consent")
        tapVisible(allow)
        tapVisible(control("Show partial"))
        let caption = text("Unsent caption")
        require(caption)
        show(caption, at: 0.42)
        try capture("caption")
        tapVisible(control("Edit full sample"))
        require(field)
        XCTAssertEqual(field.value as? String, "I want a committed relationship.")
        XCTAssertFalse(web.buttons["Finish"].firstMatch.isEnabled)
        if !field.isHittable { show(field) }
        try capture("draft")
        field.tap()
        // Wait for Safari's selection menu before replacing the draft.
        // Never copy the answer to the system clipboard.
        field.typeKey("a", modifierFlags: .command)
        let cut = safari.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", "Cut")).firstMatch
        require(cut)
        field.typeText("I want commitment.")
        XCTAssertEqual(field.value as? String, "I want commitment.")
        tapVisible(control("Pause"))
        require(text("Take your time."))
        XCTAssertFalse(field.exists)
        try capture("paused")
        tapVisible(control("Resume"))
        require(field)
        XCTAssertEqual(field.value as? String, "I want commitment.")
        tapVisible(control("Send answer"))
        require(text("You mentioned commitment"))
        if text("You mentioned commitment").frame.minY < safari.frame.height * 0.25 {
            web.swipeDown(velocity: .fast)
        }
        require(text("You mentioned commitment"))
        try capture("followup")
        tapVisible(control("Talk"))
        tapVisible(control("Show partial"))
        require(text("I run on"))
        tapVisible(control("I’m done"))
        require(text("You mentioned running"))
        if text("You mentioned running").frame.minY < safari.frame.height * 0.25 {
            web.swipeDown(velocity: .fast)
        }
        require(text("You mentioned running"))
        try capture("weekend")
        tapVisible(control("Finish"))
        require(text("What I heard"))
        require(text("Saturday"))
        try capture("review")
    }

    func testReportRead() throws {
        openReport()
        try capture("opening")
        let explore = control("Explore my report")
        show(explore, at: 0.56)
        explore.tap()
        let story = control("Your story")
        require(story)
        show(story, at: 0.32)
        try capture("contents")
        story.tap()
        tapVisible(control("See my words"))
        require(text("I run on Saturdays"))
        show(story, at: 0.20)
        try capture("words")
        tapVisible(control("Edit this passage"))
        let field = web.textViews.firstMatch
        tapVisible(field)
        field.typeKey("a", modifierFlags: .command)
        field.typeText("I enjoy quiet mornings together.")
        tapVisible(control("Preview passage"))
        let confirm = control("Confirm passage edit")
        require(confirm)
        show(confirm, at: 0.64)
        try capture("preview")
        confirm.tap()
        require(text("Your wording"))
        require(text("I enjoy quiet mornings together."))
        show(story, at: 0.24)
        try capture("edited")
    }

    func testReportReturn() throws {
        beginPoolCase()
        tapVisible(control("Explore my report"))
        let contrast = control("Your potential blind spots")
        tapVisible(contrast)
        tapVisible(control("See my words"))
        require(text("I booked a table a week ahead"))
        require(text("I enjoyed an unplanned picnic"))
        show(contrast, at: 0.18)
        try capture("contrast")
        let story = control("Your story")
        tapVisible(story)
        require(text("I enjoy quiet mornings together."))
        tapVisible(control("Remove"))
        tapVisible(control("Remove passage"))
        require(text("You removed this passage"))
        show(story, at: 0.30)
        try capture("removed")
    }

    func testReportSparse() throws {
        openReport()
        tapVisible(control("Explore my report"))
        let contrast = control("Your potential blind spots")
        tapVisible(contrast)
        require(text("enough clear information"))
        let skip = control("Skip")
        require(skip)
        show(skip, at: 0.58)
        try capture("sparse")
        skip.tap()
        XCTAssertTrue(skip.waitForNonExistence(timeout: 4))
    }

    // Exercise the same local fixtures as the Android WebView. Check actual
    // Safari hit targets, in addition to the server assertions between stages.
    func reachPhotoAction(_ target: XCUIElement) {
        require(target)
        if !target.isHittable || !web.frame.contains(target.frame) { show(target, at: 0.57) }
        XCTAssertTrue(target.isHittable)
        XCTAssertTrue(web.frame.contains(target.frame))
    }

    func withheldPhoto(_ heading: String) {
        require(text(heading))
        XCTAssertFalse(control("Share Park").exists)
        XCTAssertFalse(control("Add Park").exists)
        reachPhotoAction(web.links["Get help"].firstMatch)
        reachPhotoAction(control("Remove photo"))
    }

    func testImagePending() throws {
        beginPoolCase()
        tapVisible(control("Start as member A"))
        tapVisible(web.links["About me"].firstMatch)
        tapVisible(web.links["Photos and verification"].firstMatch)
        withheldPhoto("Checking your photo")
        XCTAssertFalse(control("Try again").exists)
        let check = control("Check status")
        reachPhotoAction(check)
        try capture("pending")
        check.tap()
        require(text("Still checking"))
        withheldPhoto("Checking your photo")
        tapVisible(control("Remove photo"))
        require(text("Choose a lead photo"))
        XCTAssertFalse(control("Share Park").exists)
        XCTAssertFalse(control("Remove photo").exists)
        try capture("removed")
    }

    func testImageRetry() throws {
        beginPoolCase()
        withheldPhoto("Photo unavailable")
        let retry = control("Try again")
        reachPhotoAction(retry)
        try capture("timeout")
        retry.tap()
        require(text("Choose a lead photo"))
        require(text("Approved"))
        let share = control("Share Park")
        require(share)
        show(share, at: 0.55)
        XCTAssertTrue(share.isHittable)
        XCTAssertTrue(web.frame.contains(share.frame))
        try capture("approved")
    }

    func testImageUnavailable() throws {
        beginPoolCase()
        withheldPhoto("Photo unavailable")
        tapVisible(control("Try again"))
        require(text("Photo still unavailable"))
        withheldPhoto("Photo unavailable")
        let help = web.links["Get help"].firstMatch
        reachPhotoAction(help)
        try capture("unavailable")
        help.tap()
        require(text("Help and privacy"))
        require(web.links["Safety Center"].firstMatch)
        try capture("help")
    }

    func testPhotoAppeal() throws {
        beginPoolCase()
        tapVisible(control("Start as member A"))
        tapVisible(web.links["About me"].firstMatch)
        tapVisible(web.links["Photos and verification"].firstMatch)
        tapVisible(web.links["Review photo checks"].firstMatch)
        require(text("Capture failed"))
        require(text("Account control"))
        require(text("Adult eligibility"))
        require(text("Private lead"))
        let request = control("Request an appeal")
        show(request, at: 0.73)
        try capture("failed")
        request.tap()
        require(text("Appeal pending"))
        let status = control("Check appeal status")
        require(status)
        if !status.isHittable { show(status, at: 0.64) }
        try capture("pending")
    }

    func testPhotoRetry() throws {
        beginPoolCase()
        require(text("New capture requested"))
        let retry = control("Retry capture")
        show(retry, at: 0.7)
        XCTAssertFalse(control("Request an appeal").exists)
        try capture("retry")
        retry.tap()
        require(text("Your lead is still private"))
        require(text("Private lead"))
        let review = control("Review lead sharing")
        require(review)
        if !review.isHittable { show(review, at: 0.65) }
        try capture("private")
    }

    func testBackupResponse() throws {
        beginPoolCase()
        require(control("Start as member A"))
        XCTAssertFalse(text("Private lead").exists)
        try chooseLocalAccount("Staff · backup", showFactor: true)
        require(text("Service paused"))
        require(text("Backup responder"))
        require(text("Primary absent"))
        require(text("Backup available"))
        let openCase = control("Open case")
        require(openCase)
        try capture("coverage")
        tapVisible(openCase)
        require(text("Immediate danger"))
        require(text("Respond by"))
        require(text("No messages submitted"))
        let acknowledge = control("Acknowledge")
        require(acknowledge)
        XCTAssertTrue(acknowledge.isHittable)
        try capture("urgent")
        acknowledge.tap()
        require(text("Acknowledged"))
        require(control("Resolve case"))
        try capture("response")
    }

    func poolView(_ name: String, available: String, batch: String, without: Int) throws {
        require(control("reviewer"))
        require(text("Review queue"))
        require(text("DC pool"))
        require(text("Eligible"))
        require(text("Explainable"))
        require(text("This batch"))
        let zero = text(String(without) + " of 7 with no options")
        require(zero)
        let ratios = web.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", available))
        XCTAssertGreaterThanOrEqual(ratios.count, available == batch ? 3 : 2)
        require(text(batch))
        if !zero.isHittable { show(zero, at: 0.63) }
        XCTAssertTrue(text("This batch").isHittable)
        XCTAssertFalse(text("30 minutes").exists)
        XCTAssertFalse(text("ROUTE-X").exists)
        try capture(name)
    }

    func testPool() throws {
        beginPoolCase()
        try chooseLocalAccount("Staff · reviewer")
        try poolView("pool", available: "6/7", batch: "6/7", without: 1)
    }

    func testCapacity() throws {
        beginPoolCase()
        try poolView("capacity", available: "6/7", batch: "2/7", without: 1)
    }

    func testOneSided() throws {
        beginPoolCase()
        try poolView("one-sided", available: "4/7", batch: "2/7", without: 3)
    }

    func testReviewedPair() throws {
        beginPoolCase()
        signOut("reviewer")
        web.buttons["Start as member A"].firstMatch.tap()
        let link = web.links["View introduction"].firstMatch
        require(link)
        link.tap()
        require(text("Would you like to meet?"))
        let card = text("Member D")
        require(card)
        show(card)
        require(text("What you share"))
        XCTAssertFalse(text("DC pool").exists)
        XCTAssertFalse(text("ROUTE-X").exists)
        try capture("reviewed")
    }

    func closureView(_ actor: String, name: String, peer: String) throws {
        require(control(actor))
        require(text("This introduction has closed."))
        require(web.links["Safety Center"].firstMatch)
        XCTAssertFalse(text(peer).exists)
        XCTAssertFalse(control("Why this introduction?").exists)
        XCTAssertFalse(web.buttons["I’d like to meet"].exists)
        XCTAssertFalse(text("30 minutes").exists)
        XCTAssertFalse(text("ROUTE-X").exists)
        XCTAssertFalse(text("DC pool").exists)
        try capture(name)
    }

    func testOwnerClosure() throws {
        beginPoolCase()
        try closureView("Member A", name: "closed-a", peer: "Member D")
    }

    func testPeerClosure() throws {
        beginPoolCase()
        signOut("Member A")
        try chooseLocalAccount("Member D · Invited")
        try closureView("Member D", name: "closed-d", peer: "Member A")
    }

    func testLimitedMatching() throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        safari.activate()
        let start = web.buttons["Start as member A"].firstMatch
        require(start)
        start.tap()
        let details = web.links["Review my details"].firstMatch
        require(details)
        details.tap()
        require(text("What I heard"))
        let dates = web.buttons["Travel limit end dates"].firstMatch
        show(dates)
        dates.tap()
        let week = web.buttons["7 days"].firstMatch
        require(week)
        if !week.isHittable { show(week) }
        week.tap()
        require(text("Search pauses"))
        let save = web.buttons["Save matching"].firstMatch
        show(save, at: 0.66)
        XCTAssertTrue(save.isEnabled)
        try capture("matching-preview")
        save.tap()
        let through = text("Matching through Feb 14, 2027")
        require(through)
        show(through)
        XCTAssertFalse(save.exists)
        try capture("matching-saved")
    }

    func testWhyThisIntroduction() throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        safari.activate()
        require(text("Would you like to meet?"))
        let why = control("Why this introduction?")
        show(why, at: 0.24)
        why.tap()
        require(text("Shared direction"))
        require(text("Practicality"))
        require(text("Why now"))
        XCTAssertFalse(text("30 minutes").exists)
        XCTAssertFalse(text("ROUTE-X").exists)
        try capture("why")
        let checks = control("My matching checks")
        show(checks, at: 0.24)
        checks.tap()
        let source = web.links["View travel limit source"].firstMatch
        show(source, at: 0.65)
        require(text("30 minutes"))
        XCTAssertFalse(text("20 minutes").exists)
        try capture("checks")
        source.tap()
        require(web.buttons["Travel limit end dates"].firstMatch)
        require(text("Matching through Feb 14, 2027"))
    }

    func testMatchingExpired() throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        safari.activate()
        require(text("This introduction has closed."))
        XCTAssertFalse(control("Why this introduction?").exists)
        XCTAssertFalse(control("My matching checks").exists)
        XCTAssertFalse(text("30 minutes").exists)
        XCTAssertFalse(web.buttons["I’d like to meet"].exists)
        let details = web.links["Review my details"].firstMatch
        require(details)
        try capture("closed")
        details.tap()
        require(text("What I heard"))
        show(text("Matching ended"))
        require(text("Review this limit before your search can continue"))
        XCTAssertFalse(text("Matching through Feb 14, 2027").exists)
        try capture("matching-ended")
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

// The harness appends one test per stage to the temporary project. The
// fictional prompts come from the same checked journey table as Android.
extension Rotation {
    private struct AskExample: Decodable {
        let question: String
        let title: String
        let shot: String
    }

    func returnHomeAfterAsk() throws {
        let home = web.links["Home"].firstMatch
        for _ in 0..<6 {
            if home.exists && home.isHittable { break }
            web.swipeDown(velocity: .fast)
        }
        tapVisible(home)
    }

    // Never invoke Send. Verify the settled control and the visible recipient
    // against the actual keyboard, including after a multiline edit.
    func verifyDraft(_ message: XCUIElement, _ value: String, _ name: String) throws {
        let recipient = text("To member D")
        let send = web.buttons["Send"].firstMatch
        require(recipient)
        require(send)
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.7))
        let before = send.frame
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.2))
        XCTAssertEqual(before.minY, send.frame.minY, accuracy: 1)
        XCTAssertEqual(message.value as? String, value)
        XCTAssertFalse(text("Optional opener").exists)
        let keyboard = safari.keyboards.firstMatch
        let bounds = web.frame.intersection(safari.frame)
        let bottom = keyboard.exists ? min(bounds.maxY, keyboard.frame.minY) : bounds.maxY
        for element in [recipient, message, send] {
            XCTAssertTrue(bounds.contains(element.frame))
            XCTAssertTrue(element.isHittable)
            XCTAssertGreaterThanOrEqual(bottom - element.frame.maxY, 8)
        }
        XCTAssertGreaterThanOrEqual(send.frame.height, 52)
        XCTAssertTrue(send.isEnabled)
        try captureAsk(name)
    }

    func captureAsk(_ name: String) throws {
        let rect = web.frame.intersection(safari.frame)
        let path = FileManager.default.temporaryDirectory.appendingPathComponent(name + ".json")
        try JSONEncoder().encode(["width":rect.width, "height":rect.height]).write(to:path,options:.atomic)
        try capture(name)
    }

    func askOption(_ label: String, _ value: String, _ choice: String) {
        let select = web.descendants(matching: .any).matching(NSPredicate(
            format: "value == %@ OR label == %@", value, label
        )).firstMatch
        tapVisible(select)
        let option = safari.descendants(matching: .any).matching(NSPredicate(
            format: "label == %@", choice)).firstMatch
        if option.waitForExistence(timeout: 3) {
            option.tap()
        } else {
            let wheel = safari.pickerWheels.firstMatch
            require(wheel)
            wheel.adjust(toPickerWheelValue: choice)
        }
        let done = safari.buttons["Done"].firstMatch
        if done.exists && done.isHittable { done.tap() }
    }

    func runAsk(_ encoded: String, member: Bool, login: Bool, voice: Bool,
                engine: Bool, liveShots: [String]) throws {
        let input = try XCTUnwrap(Data(base64Encoded: encoded))
        let examples = try JSONDecoder().decode([AskExample].self, from: input)
        beginPoolCase()
        if login { tapVisible(control("Start as member A")) }
        require(control(member ? "Member A" : "Start as member A"))
        for item in examples {
            tapVisible(control("Ask Shero"))
            let field = web.textFields["Ask Shero"].firstMatch
            require(field)
            if voice {
                tapVisible(control("Start voice"))
                tapVisible(control("Show transcript"))
                require(text("Transcript ready"))
            } else {
                tapVisible(field)
                field.typeText(item.question)
            }
            XCTAssertTrue((field.value as? String) == item.question, "Unexpected request field value")
            if item.shot == "J04" {
                let rect = web.frame.intersection(safari.frame)
                let path = FileManager.default.temporaryDirectory.appendingPathComponent("keyboard.json")
                try JSONEncoder().encode(["width":rect.width, "height":rect.height]).write(to:path,options:.atomic)
                try capture("keyboard")
            }
            let submit = control("Ask")
            require(submit)
            XCTAssertTrue(submit.isEnabled)
            tapVisible(submit)
            let heading = control(item.title)
            XCTAssertTrue(heading.waitForExistence(timeout: 10))
            XCTAssertTrue(safari.keyboards.firstMatch.waitForNonExistence(timeout: 4))
            XCTAssertTrue(heading.isHittable)
            XCTAssertFalse(text("ROUTE-X").exists)
            XCTAssertFalse(text("PRIVATE-CHAT-X").exists)
            if engine && liveShots.contains(item.shot) {
                require(text("Local LLM"))
            }
            if item.shot == "J04-preview" {
                require(text("Matching is off."))
                require(text("this detail expires"))
                XCTAssertTrue(control("Share this wording").isHittable)
                for action in [control("Share this wording"),control("Cancel")] {
                    XCTAssertGreaterThanOrEqual(field.frame.minY - action.frame.maxY, 8)
                }
                XCTAssertTrue(control("Cancel").isHittable)
                let review = web.links["Review my choices"].firstMatch
                require(review)
                XCTAssertTrue(review.isHittable)
                print("J04 review link to input \(field.frame.minY - review.frame.maxY) points")
                XCTAssertGreaterThanOrEqual(field.frame.minY - review.frame.maxY, 16)
            } else if item.shot.hasPrefix("J04") {
                require(text("I enjoy weekend runs"))
                require(text("March 14"))
                require(text("February 12"))
                XCTAssertFalse(text("Saturday").exists)
            }
            if item.shot == "J06-closed" {
                require(text("current introduction"))
                require(control("Back to Home"))
                XCTAssertFalse(control("View introduction").exists)
            }
            if item.shot.hasPrefix("J13") {
                let report = control("Report a concern")
                let block = control("Block a member")
                require(report)
                require(block)
                XCTAssertTrue(report.frame.minY < block.frame.minY || report.frame.minX < block.frame.minX)
            }
            if item.shot == "J14" {
                require(text("February 8, 2027"))
                require(text("Current permissions"))
                XCTAssertEqual(web.staticTexts.matching(NSPredicate(format:"label CONTAINS 'Reviewer'")).count, 2)
            }
            let close = web.buttons["Close"].firstMatch
            require(close)
            XCTAssertTrue(close.isHittable)
            // XCUI reports the Safari web view in screen points. The PNG is
            // separately measured in physical pixels by the host.
            let viewport = web.frame.intersection(safari.frame)
            XCTAssertFalse(viewport.isEmpty)
            XCTAssertTrue(viewport.contains(heading.frame))
            let size = ["width": viewport.width, "height": viewport.height]
            let file = FileManager.default.temporaryDirectory.appendingPathComponent(item.shot + ".json")
            try JSONEncoder().encode(size).write(to: file, options: .atomic)
            try capture(item.shot)
            if engine && item.shot == "J07" {
                let draft = web.textViews.firstMatch
                tapVisible(draft)
                require(safari.keyboards.firstMatch)
                draft.typeKey("a", modifierFlags: .command)
                let edit = "Which book is your favorite?"
                draft.typeText(edit)
                XCTAssertEqual(draft.value as? String, edit)
                // Commit Safari’s native selection before checking the transfer.
                tapVisible(heading)
                XCTAssertTrue(safari.keyboards.firstMatch.waitForNonExistence(timeout: 4))
                XCTAssertEqual(draft.value as? String, edit)
                tapVisible(control("Use as a draft"))
                let message = web.textViews["Message"].firstMatch
                require(message)
                XCTAssertEqual(message.value as? String, edit)
                try verifyDraft(message, edit, "J07-unsent")
                tapVisible(message)
                require(safari.keyboards.firstMatch)
                message.typeKey("a", modifierFlags: .command)
                let multiline = "Would you like to compare our favorite books?\nI can bring my latest read."
                message.typeText(multiline)
                try verifyDraft(message, multiline, "J07-multiline")
                tapVisible(text("To member D"))
                XCTAssertTrue(safari.keyboards.firstMatch.waitForNonExistence(timeout: 4))
                try returnHomeAfterAsk()
                XCTAssertTrue(message.waitForNonExistence(timeout: 5))
                continue
            }
            if engine && item.shot == "J08" {
                askOption("When in DC?", "Choose a day", "Thu, Feb 11 · 6–8 pm DC")
                askOption("Where?", "Choose an area", "Central DC")
                tapVisible(control("Review availability"))
                require(text("Unsaved · Thu, Feb 11"))
                let plan = control("Make a plan")
                let summary = text("Unsaved · Thu, Feb 11")
                let area = control("Central DC")
                require(area)
                require(text("West DC"))
                require(text("Mon, Feb 8"))
                RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.7))
                let before = plan.frame
                RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.2))
                XCTAssertEqual(before.minY, plan.frame.minY, accuracy: 1)
                for item in [plan, summary, area] {
                    XCTAssertTrue(item.isHittable)
                    XCTAssertTrue(web.frame.intersection(safari.frame).contains(item.frame))
                }
                try captureAsk("J08-unsaved")
                tapVisible(control("Cancel edit"))
                try returnHomeAfterAsk()
                XCTAssertTrue(control("Cancel edit").waitForNonExistence(timeout: 5))
                continue
            }
            close.tap()
            XCTAssertTrue(field.waitForNonExistence(timeout: 4))
        }
    }
}
