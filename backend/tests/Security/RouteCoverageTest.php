<?php

declare(strict_types=1);

namespace App\Tests\Security;

use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Routing\RouterInterface;

/** Uma rota nova com {id} (ou {rowId}, {accountId}, ...) sem caso no IdorTest faz este teste falhar. */
final class RouteCoverageTest extends KernelTestCase
{
    public function testEveryIdRouteHasAnIdorCase(): void
    {
        self::bootKernel();
        $router = self::getContainer()->get(RouterInterface::class);

        $uncovered = [];
        foreach ($router->getRouteCollection() as $name => $route) {
            if (str_starts_with($route->getPath(), '/api/v1/')
                && 1 === preg_match('/\{\w*id\}/i', $route->getPath())
                && !\array_key_exists($name, IdorTest::ROUTES)) {
                $uncovered[] = $name.' '.$route->getPath();
            }
        }

        self::assertSame([], $uncovered, "Routes without an IDOR test:\n".implode("\n", $uncovered));
    }

    public function testEveryIdorCaseIsARealRoute(): void
    {
        self::bootKernel();
        $routes = self::getContainer()->get(RouterInterface::class)->getRouteCollection();

        foreach (IdorTest::ROUTES as $name => [$method]) {
            $route = $routes->get($name);
            self::assertNotNull($route, "IdorTest::ROUTES names a route that does not exist: $name");
            self::assertContains($method, $route->getMethods(), "$name does not accept $method");
        }
    }
}
